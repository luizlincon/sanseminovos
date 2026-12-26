"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { TEXTO_CONSENTIMENTO_BALCAO } from "@/lib/crm";
import { digitos } from "@/lib/documentos";
import { numeroBR } from "@/lib/numero";
import { deLocal } from "@/lib/formato";
import { conferir, exigirVendedor, voltar } from "@/lib/sessao";

const uuid = (v: unknown) => z.uuid().parse(v);
const txt = (max: number) => z.string().trim().max(max).default("");
const valor = z.string().default("").transform(numeroBR).pipe(z.number().max(99_999_999).nullable());
const esquema = z.object({
  nome: z.string().trim().min(1).max(120), telefone: z.string().transform(digitos).pipe(z.string().min(10).max(13)),
  email: z.union([z.literal(""), z.email()]).default(""), interesse: txt(160), orcamento: valor,
  pagamento: z.enum(["", "avista", "financiado", "troca"]).default(""), troca_modelo: txt(80),
  troca_ano: z.string().default("").transform((s) => (/^\d{4}$/.test(s) ? Number(s) : null)), troca_valor: valor, cidade: txt(60),
  origem: z.enum(["balcao", "marketplace", "indicacao", "instagram", "whatsapp", "outro"]).default("balcao"),
});
const consentimento = () => ({ consentimento_em: new Date().toISOString(), consentimento_origem: "balcao", consentimento_texto: TEXTO_CONSENTIMENTO_BALCAO });

export async function salvarCliente(id: string | null, form: FormData) {
  const { sb, vendedor } = await exigirVendedor();
  const volta = id ? `/painel/crm/${uuid(id)}` : "/painel/crm/novo";
  const p = esquema.safeParse(Object.fromEntries(form));
  if (!p.success) await voltar(volta, `Confira o campo “${String(p.error.issues[0].path[0])}”.`, "erro");
  const dados = { ...p.data!, email: p.data!.email || null };
  if (id) {
    await conferir(await sb.from("clientes_crm").update(dados).eq("id", id), volta);
    await voltar(volta, "Cliente atualizado.");
  }
  const r = await sb.from("clientes_crm").insert({ ...dados, vendedor_id: vendedor.id, ...(form.get("consentiu") ? consentimento() : {}) }).select("id").single();
  await conferir(r, volta);
  redirect(`/painel/crm/${r.data!.id}`);
}

export async function registrarConsentimento(id: string) {
  const { sb } = await exigirVendedor();
  const volta = `/painel/crm/${uuid(id)}`;
  await conferir(await sb.from("clientes_crm").update(consentimento()).eq("id", id), volta);
  await voltar(volta, "Consentimento registrado.");
}
export async function marcarOptOut(id: string) {
  const { sb } = await exigirVendedor();
  const volta = `/painel/crm/${uuid(id)}`;
  await conferir(await sb.from("clientes_crm").update({ opt_out_em: new Date().toISOString() }).eq("id", id), volta);
  await voltar(volta, "Cliente não receberá mais mensagens.");
}

export async function moverEtapa(id: string, etapa: string, motivo?: string) {
  const { sb } = await exigirVendedor();
  const r = await sb.from("clientes_crm").update({ etapa, motivo_perda: motivo?.slice(0, 200) ?? null }).eq("id", uuid(id));
  if (r.error) return { erro: r.error.code === "P0001" ? r.error.message : "Não foi possível mover" };
  revalidatePath("/painel/crm");
  revalidatePath(`/painel/crm/${id}`);
  return {};
}
export async function moverEtapaForm(id: string, form: FormData) {
  const r = await moverEtapa(id, String(form.get("etapa")), String(form.get("motivo") ?? ""));
  await voltar(`/painel/crm/${id}`, r.erro ?? "Etapa atualizada.", r.erro ? "erro" : "ok");
}

export async function registrarInteracao(cliente: string, form: FormData) {
  const { sb, vendedor } = await exigirVendedor();
  const volta = `/painel/crm/${uuid(cliente)}`;
  await conferir(await sb.from("interacoes").insert({ vendedor_id: vendedor.id, cliente_id: cliente, tipo: String(form.get("tipo")), resumo: String(form.get("resumo") ?? "").slice(0, 2000) }), volta);
  await voltar(volta, "Registrado.");
}

export async function criarTarefa(cliente: string, form: FormData) {
  const { sb, vendedor } = await exigirVendedor();
  const volta = `/painel/crm/${uuid(cliente)}`;
  const quando = String(form.get("quando"));
  if (!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(quando)) await voltar(volta, "Informe data e hora.", "erro");
  if (form.get("enviar")) {
    if (String(form.get("recorrencia") ?? "")) await voltar(volta, "O envio automático é de uma vez só: deixe “Repetir” em “Não”.", "erro");
    await conferir(await sb.rpc("agendar_mensagem", { p_cliente: cliente, p_titulo: String(form.get("titulo")).trim().slice(0, 160), p_quando: deLocal(quando), p_texto: String(form.get("mensagem") ?? "") }), volta);
    await voltar(volta, "Lembrete criado e mensagem agendada.");
  }
  await conferir(await sb.from("tarefas_lembretes").insert({
    vendedor_id: vendedor.id, cliente_id: cliente, titulo: String(form.get("titulo")).trim().slice(0, 160),
    tipo: String(form.get("tipo")), vence_em: deLocal(quando), recorrencia: String(form.get("recorrencia") ?? ""),
  }), volta);
  await voltar(volta, "Lembrete criado.");
}
export async function tarefa(id: string, acao: "concluir" | "adiar", volta: string) {
  const { sb } = await exigirVendedor();
  const destino = /^\/painel(\/crm\/[0-9a-f-]{36})?$/.test(volta) ? volta : "/painel";
  const mudanca = acao === "concluir" ? { status: "concluida" } : { vence_em: new Date(Date.now() + 86_400_000).toISOString() };
  await conferir(await sb.from("tarefas_lembretes").update(mudanca).eq("id", uuid(id)).eq("status", "aberta"), destino);
  await voltar(destino, acao === "concluir" ? "Concluída." : "Adiada para amanhã neste horário.");
}

export async function adicionarEtiqueta(cliente: string, form: FormData) {
  const { sb, vendedor } = await exigirVendedor();
  const volta = `/painel/crm/${uuid(cliente)}`;
  const nome = String(form.get("nome")).trim().toLowerCase().slice(0, 30);
  if (!nome) redirect(volta);
  let { data: e } = await sb.from("etiquetas").select("id").eq("vendedor_id", vendedor.id).eq("nome", nome).maybeSingle();
  if (!e) {
    const r = await sb.from("etiquetas").insert({ vendedor_id: vendedor.id, nome }).select("id").single();
    await conferir(r, volta);
    e = r.data;
  }
  const r = await sb.from("cliente_etiquetas").insert({ vendedor_id: vendedor.id, cliente_id: cliente, etiqueta_id: e!.id });
  if (r.error && r.error.code !== "23505") await conferir(r, volta);
  redirect(volta);
}
export async function removerEtiqueta(cliente: string, etiqueta: string) {
  const { sb } = await exigirVendedor();
  await conferir(await sb.from("cliente_etiquetas").delete().eq("cliente_id", uuid(cliente)).eq("etiqueta_id", uuid(etiqueta)), `/painel/crm/${cliente}`);
  redirect(`/painel/crm/${cliente}`);
}
export async function apagarCliente(id: string, form: FormData) {
  const { sb } = await exigirVendedor();
  if (form.get("confirmo") !== "APAGAR") await voltar(`/painel/crm/${uuid(id)}`, "Digite APAGAR para confirmar.", "erro");
  await conferir(await sb.rpc("apagar_cliente", { p_cliente: uuid(id) }), `/painel/crm/${id}`);
  await voltar("/painel/crm", "Dados do cliente apagados.");
}
export async function lerNotificacoes() {
  const { sb, vendedor } = await exigirVendedor();
  await sb.from("notificacoes").update({ lida_em: new Date().toISOString() }).eq("vendedor_id", vendedor.id).is("lida_em", null);
  revalidatePath("/painel");
}
