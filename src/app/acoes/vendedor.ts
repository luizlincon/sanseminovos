"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { NOMES_CIDADES } from "@/lib/cidades";
import { cnpjValido, cpfValido, digitos } from "@/lib/documentos";
import { arquivosDaFoto, hashArquivo, salvarImagem } from "@/lib/imagem";
import { fichaDoFormulario } from "@/lib/ficha";
import { numeroBR } from "@/lib/numero";
import { conferir, exigirLogin, exigirVendedor, msgErro, voltar } from "@/lib/sessao";
import { servico } from "@/lib/supabase/server";

const telefone = z.string().transform(digitos).pipe(z.string().min(10).max(13));
const cidade = z.enum(NOMES_CIDADES as [string, ...string[]]);
const txt = (max: number) => z.string().trim().max(max).default("");

export async function cadastrarVendedor(form: FormData) {
  const { sb } = await exigirLogin();
  const p = z.object({
    tipo: z.enum(["loja", "autonomo"]), nome: z.string().trim().min(2).max(80), cidade, whatsapp: telefone,
    documento: z.string().transform(digitos), endereco: txt(200), responsavel: txt(120), horario: txt(120),
  }).safeParse(Object.fromEntries(form));
  if (!p.success) await voltar("/painel/cadastro", "Confira nome, cidade e WhatsApp com DDD.", "erro");
  const d = p.data!;
  if (d.tipo === "loja" ? !cnpjValido(d.documento) : !cpfValido(d.documento)) {
    await voltar("/painel/cadastro", d.tipo === "loja" ? "CNPJ inválido." : "CPF inválido.", "erro");
  }
  const r = await sb.rpc("criar_vendedor", { p_tipo: d.tipo, p_nome: d.nome, p_cidade: d.cidade, p_whatsapp: d.whatsapp, p_documento: d.documento, p_endereco: d.endereco, p_responsavel: d.responsavel, p_horario: d.horario });
  await conferir(r, "/painel/cadastro");
  const fachada = form.get("fachada");
  if (d.tipo === "loja" && fachada instanceof File && fachada.size) {
    try {
      const path = await salvarImagem(fachada, `fachadas/${r.data}`, "capa");
      await servico().from("lojas").update({ fachada_path: path }).eq("vendedor_id", r.data);
    } catch {
      await voltar("/painel", "Cadastro enviado, mas a foto da fachada não pôde ser salva.", "erro");
    }
  }
  await voltar("/painel", "Cadastro enviado para verificação.");
}

const ano = new Date().getFullYear() + 1;
const esquemaAnuncio = z.object({
  tipo: z.enum(["carro", "moto"]), marca: z.string().trim().min(2).max(40), modelo: z.string().trim().min(1).max(60), versao: txt(60),
  ano: z.coerce.number().int().min(1950).max(ano),
  km: z.string().transform(digitos).pipe(z.string().min(1)).transform(Number).pipe(z.number().max(2_000_000)),
  preco: z.string().transform((s) => numeroBR(s) ?? 0).pipe(z.number().positive().max(99_999_999)),
  lat: z.string().default("").transform((s) => (s ? Number(s) : null)).pipe(z.number().min(-34).max(6).nullable()),
  lng: z.string().default("").transform((s) => (s ? Number(s) : null)).pipe(z.number().min(-75).max(-34).nullable()),
  cidade, cambio: z.enum(["", "manual", "automatico"]), combustivel: z.enum(["", "flex", "gasolina", "etanol", "diesel", "eletrico", "hibrido", "gnv"]),
  descricao: txt(3000),
});

export async function salvarAnuncio(id: string | null, form: FormData) {
  const { sb, vendedor } = await exigirVendedor();
  const volta = id ? `/painel/anuncios/${id}` : "/painel/anuncios/novo";
  const p = esquemaAnuncio.safeParse(Object.fromEntries(form));
  if (!p.success) await voltar(volta, `Confira o campo “${String(p.error.issues[0].path[0])}”.`, "erro");
  const { lat, lng, ...resto } = p.data!;
  // sem localização nova, o banco mantém a atual ou usa o centro da cidade
  const dados = lat != null && lng != null ? { ...resto, lat, lng } : resto;
  const r = id
    ? await sb.from("anuncios").update(dados).eq("id", id).eq("vendedor_id", vendedor.id).select("id, em_revisao").single()
    : await sb.from("anuncios").insert({ ...dados, ficha: fichaDoFormulario(form), vendedor_id: vendedor.id }).select("id, em_revisao").single();
  await conferir(r, volta);
  await voltar(`/painel/anuncios/${r.data!.id}`, r.data!.em_revisao ? "Salvo. O preço está bem abaixo da referência e passará por revisão." : id ? "Anúncio salvo." : "Rascunho salvo. Agora envie as fotos.");
}

export async function mudarStatus(id: string, status: "ativo" | "pausado" | "vendido" | "rascunho", voltaLista?: string) {
  const { sb, vendedor } = await exigirVendedor();
  const s = z.enum(["ativo", "pausado", "vendido", "rascunho"]).parse(status);
  const volta = voltaLista === "/painel/anuncios" ? voltaLista : `/painel/anuncios/${z.uuid().parse(id)}`;
  await conferir(await sb.from("anuncios").update({ status: s }).eq("id", id).eq("vendedor_id", vendedor.id), volta);
  await voltar(volta, { ativo: "Anúncio publicado.", pausado: "Anúncio pausado.", vendido: "Marcado como vendido. Parabéns!", rascunho: "Voltou para rascunho." }[s]);
}

export async function salvarDescricao(id: string, form: FormData) {
  const { sb, vendedor } = await exigirVendedor();
  const volta = `/painel/anuncios/${z.uuid().parse(id)}`;
  const p = txt(3000).safeParse(form.get("descricao") ?? "");
  if (!p.success) await voltar(volta, "A descrição pode ter até 3000 caracteres.", "erro");
  await conferir(await sb.from("anuncios").update({ descricao: p.data }).eq("id", id).eq("vendedor_id", vendedor.id).select("id").single(), volta);
  await voltar(volta, "Descrição salva.");
}

/** Uma foto por chamada: a tela envia em sequência, já comprimidas. */
export async function enviarFoto(anuncio: string, form: FormData): Promise<{ erro?: string }> {
  const { sb, vendedor, user } = await exigirVendedor();
  if (vendedor.status !== "aprovado") return { erro: "Sua verificação precisa ser aprovada antes de enviar fotos" };
  if ((await servico().rpc("limitar_acao", { p_chave: `foto:${user.id}`, p_max: 60, p_segundos: 3600 })).error) {
    return { erro: "Muitas fotos em pouco tempo. Aguarde um pouco." };
  }
  // a leitura pública também devolve anúncio alheio: confere o dono antes de usar a chave de serviço
  const { data: a } = await sb.from("anuncios").select("id").eq("id", z.uuid().parse(anuncio)).eq("vendedor_id", vendedor.id).maybeSingle();
  const arquivo = form.get("foto");
  if (!a || !(arquivo instanceof File)) return { erro: "Anúncio não encontrado" };
  const hash = await hashArquivo(arquivo);
  const { data: repetida } = await servico().from("fotos_anuncio").select("id").eq("anuncio_id", a.id).eq("hash", hash).maybeSingle();
  if (repetida) return { erro: "Essa foto já foi enviada" };
  let path: string;
  try {
    path = await salvarImagem(arquivo, a.id);
  } catch (e) {
    return { erro: e instanceof Error ? e.message : "Falha ao salvar a foto" };
  }
  const { data: ult } = await servico().from("fotos_anuncio").select("ordem, capa").eq("anuncio_id", a.id).order("ordem", { ascending: false });
  const { error } = await servico().from("fotos_anuncio").insert({ anuncio_id: a.id, path, hash, ordem: (ult?.[0]?.ordem ?? -1) + 1, capa: !ult?.some((f) => f.capa) });
  if (error) {
    await servico().storage.from("fotos").remove(arquivosDaFoto(path));
    return { erro: msgErro(error) };
  }
  revalidatePath(`/painel/anuncios/${a.id}`);
  return {};
}

export async function acaoFoto(anuncio: string, foto: string, acao: "apagar" | "capa" | "subir") {
  const { sb, vendedor } = await exigirVendedor();
  const volta = `/painel/anuncios/${z.uuid().parse(anuncio)}`;
  const { data: a } = await sb.from("anuncios").select("id, fotos_anuncio(id, path, ordem, capa)").eq("id", anuncio).eq("vendedor_id", vendedor.id).single();
  const fotos = [...(a?.fotos_anuncio ?? [])].sort((x, y) => x.ordem - y.ordem);
  const i = fotos.findIndex((f) => f.id === foto);
  if (i < 0) redirect(volta);
  if (acao === "apagar") {
    await conferir(await sb.from("fotos_anuncio").delete().eq("id", foto), volta);
    await servico().storage.from("fotos").remove(arquivosDaFoto(fotos[i].path));
  } else if (acao === "capa") {
    await conferir(await sb.from("fotos_anuncio").update({ capa: false }).eq("anuncio_id", anuncio), volta);
    await conferir(await sb.from("fotos_anuncio").update({ capa: true }).eq("id", foto), volta);
  } else if (i > 0) {
    [fotos[i - 1], fotos[i]] = [fotos[i], fotos[i - 1]];
    for (const [ordem, f] of fotos.entries()) await conferir(await sb.from("fotos_anuncio").update({ ordem }).eq("id", f.id), volta);
  }
  redirect(volta);
}
