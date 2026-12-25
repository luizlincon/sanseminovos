"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { NOMES_CIDADES } from "@/lib/cidades";
import { salvarImagem } from "@/lib/imagem";
import { conferir, exigirVendedor, voltar } from "@/lib/sessao";
import { servico } from "@/lib/supabase/server";

const P = "/painel/loja";
export async function salvarPerfil(form: FormData) {
  const { sb, vendedor } = await exigirVendedor();
  const p = z.object({ cidade: z.enum(NOMES_CIDADES as [string, ...string[]]), descricao: z.string().trim().max(1000).default(""), endereco: z.string().trim().max(200).default(""), horario: z.string().trim().max(120).default("") }).safeParse(Object.fromEntries(form));
  if (!p.success) await voltar(P, "Confira os dados do perfil.", "erro");
  const d = p.data!;
  await conferir(await sb.from("vendedores").update({ cidade: d.cidade, descricao: d.descricao }).eq("id", vendedor.id), P);
  if (vendedor.tipo === "loja") {
    if (!d.endereco) await voltar(P, "Informe o endereço da loja.", "erro");
    await conferir(await sb.from("lojas").update({ endereco: d.endereco, horario: d.horario }).eq("vendedor_id", vendedor.id), P);
  }
  revalidatePath(`/loja/${vendedor.slug}`);
  await voltar(P, "Perfil salvo.");
}
export async function salvarEndereco(form: FormData) {
  const { sb } = await exigirVendedor();
  await conferir(await sb.rpc("alterar_endereco_loja", { p_slug: String(form.get("slug") ?? "").trim().toLowerCase() }), P);
  await voltar(P, "Endereço da sua loja atualizado.");
}
export async function salvarImagemLoja(qual: "logo" | "capa", form: FormData) {
  const { vendedor } = await exigirVendedor();
  const arquivo = form.get("imagem");
  if (!(arquivo instanceof File) || !arquivo.size) await voltar(P, "Escolha uma imagem.", "erro");
  const coluna = qual === "logo" ? "logo_path" : "capa_path";
  let path = "";
  try {
    path = await salvarImagem(arquivo as File, `lojas/${vendedor.id}`, qual === "logo" ? "logo" : "capa");
  } catch (e) {
    await voltar(P, e instanceof Error ? e.message : "Falha ao salvar a imagem", "erro");
  }
  const antigo = vendedor[coluna] as string | null;
  await conferir(await servico().from("vendedores").update({ [coluna]: path }).eq("id", vendedor.id), P);
  if (antigo) await servico().storage.from("fotos").remove([antigo]);
  await voltar(P, "Imagem atualizada.");
}
