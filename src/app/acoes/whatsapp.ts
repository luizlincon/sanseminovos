"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { digitos } from "@/lib/documentos";
import { SUGESTOES } from "@/lib/textos";
import * as evo from "@/lib/evolution";
import { conferir, exigirVendedor, voltar } from "@/lib/sessao";
import { servico } from "@/lib/supabase/server";

const P = "/painel/whatsapp";
const uuid = (v: unknown) => z.uuid().parse(v);
/** O nome vem do id do vendedor logado, nunca do navegador: uma loja não alcança a instância de outra. */
const nomeDe = (vendedor: string) => `ss-${vendedor.replace(/-/g, "")}`;

export async function parear(): Promise<{ qr?: string | null; erro?: string }> {
  const { vendedor } = await exigirVendedor();
  if (!evo.configurada()) return { erro: "O servidor do WhatsApp ainda não foi configurado." };
  if (vendedor.status !== "aprovado") return { erro: "Conecte o WhatsApp depois que a verificação for aprovada." };
  const nome = nomeDe(vendedor.id);
  const { error } = await servico().from("whatsapp_instancias").upsert({ vendedor_id: vendedor.id, nome_instancia: nome }, { onConflict: "vendedor_id", ignoreDuplicates: true });
  if (error) return { erro: "Não foi possível preparar a conexão." };
  try {
    if ((await evo.estado(nome).catch(() => "close")) === "open") return (await conferirConexao(), {});
    const qr = await evo.parear(nome);
    await servico().from("whatsapp_instancias").update({ status: "pareando", ultimo_erro: null }).eq("vendedor_id", vendedor.id);
    return { qr };
  } catch {
    return { erro: "O servidor do WhatsApp não respondeu. Tente em instantes; o resto do sistema segue funcionando." };
  }
}
export async function conferirConexao(): Promise<boolean> {
  const { vendedor } = await exigirVendedor();
  if (!evo.configurada()) return false;
  const aberto = await evo.estado(nomeDe(vendedor.id)).then((s) => s === "open").catch(() => null);
  if (aberto === null) return false;
  await servico().from("whatsapp_instancias").update(aberto ? { status: "conectado", conectado_em: new Date().toISOString() } : { status: "desconectado" }).eq("vendedor_id", vendedor.id);
  return aberto;
}
export async function desconectar() {
  const { vendedor } = await exigirVendedor();
  try {
    await evo.desconectar(nomeDe(vendedor.id));
  } catch {
    await voltar(P, "Não foi possível falar com o servidor do WhatsApp.", "erro");
  }
  await servico().from("whatsapp_instancias").update({ status: "desconectado" }).eq("vendedor_id", vendedor.id);
  await voltar(P, "WhatsApp desconectado.");
}
export async function salvarLimites(form: FormData) {
  const { sb, vendedor } = await exigirVendedor();
  const n = (k: string) => Number(form.get(k));
  const fone = digitos(String(form.get("numero_lembrete") ?? ""));
  await conferir(await sb.from("whatsapp_instancias").update({
    limite_hora: n("limite_hora"), limite_dia: n("limite_dia"), intervalo_seg: n("intervalo_seg"), hora_inicio: n("hora_inicio"), hora_fim: n("hora_fim"),
    numero_lembrete: fone ? (fone.length <= 11 ? `55${fone}` : fone) : null,
  }).eq("vendedor_id", vendedor.id), P);
  await voltar(P, "Configuração salva.");
}
export async function retomar() {
  const { sb, vendedor } = await exigirVendedor();
  await conferir(await sb.rpc("retomar_instancia", { p_vendedor: vendedor.id }), P);
  await voltar(P, "Envios retomados.");
}
export async function salvarModelo(id: string | null, form: FormData) {
  const { sb, vendedor } = await exigirVendedor();
  const dados = { nome: String(form.get("nome")).trim().slice(0, 60), texto: String(form.get("texto")).trim().slice(0, 1000), aprovado_em: form.get("aprovo") ? new Date().toISOString() : null };
  await conferir(id ? await sb.from("whatsapp_templates").update(dados).eq("id", uuid(id)) : await sb.from("whatsapp_templates").insert({ ...dados, vendedor_id: vendedor.id }), P);
  await voltar(P, dados.aprovado_em ? "Modelo salvo e aprovado." : "Modelo salvo. Falta aprovar para usar.");
}
export async function salvarRegra(gatilho: string, form: FormData) {
  const { sb, vendedor } = await exigirVendedor();
  const modelo = String(form.get("modelo") ?? "");
  if (!modelo) {
    await conferir(await sb.from("whatsapp_regras").delete().eq("vendedor_id", vendedor.id).eq("gatilho", gatilho), P);
    await voltar(P, "Regra desligada.");
  }
  await conferir(await sb.from("whatsapp_regras").upsert({ vendedor_id: vendedor.id, gatilho, template_id: uuid(modelo), dias: Number(form.get("dias") || 1), ativa: true }, { onConflict: "vendedor_id,gatilho" }), P);
  await voltar(P, "Regra ligada.");
}
/** Um clique: cria os modelos sugeridos (o clique é a aprovação) e liga resposta e follow-up. */
export async function ligarAtendimento() {
  const { sb, vendedor } = await exigirVendedor();
  for (const [gatilho, m] of Object.entries(SUGESTOES)) {
    const { data: existe } = await sb.from("whatsapp_regras").select("id").eq("vendedor_id", vendedor.id).eq("gatilho", gatilho).maybeSingle();
    if (existe) continue; // não mexe no que o vendedor já configurou
    const r = await sb.from("whatsapp_templates").insert({ vendedor_id: vendedor.id, nome: m.nome, texto: m.texto, aprovado_em: new Date().toISOString() }).select("id").single();
    await conferir(r, P);
    await conferir(await sb.from("whatsapp_regras").insert({ vendedor_id: vendedor.id, gatilho, template_id: r.data!.id, dias: m.dias }), P);
  }
  await voltar(P, "Atendimento automático ligado.");
}
export async function enviarMensagem(cliente: string, form: FormData) {
  const { sb } = await exigirVendedor();
  const volta = `/painel/crm/${uuid(cliente)}`;
  const modelo = String(form.get("modelo") ?? "");
  await conferir(await sb.rpc("enfileirar_envio", { p_cliente: cliente, p_texto: String(form.get("texto") ?? ""), p_template: modelo ? uuid(modelo) : null }), volta);
  await voltar(volta, "Na fila. Sai no horário permitido, respeitando o intervalo entre mensagens.");
}
export async function cancelarEnvio(id: string, volta: string) {
  const { sb } = await exigirVendedor();
  const destino = /^\/painel\/(whatsapp|crm\/[0-9a-f-]{36})$/.test(volta) ? volta : P;
  await conferir(await sb.rpc("cancelar_envio", { p_id: uuid(id) }), destino);
  redirect(destino);
}
