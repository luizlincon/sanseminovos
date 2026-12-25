import "server-only";
import { servico } from "./supabase/server";

type Dados = { key?: Record<string, unknown>; pushName?: string; message?: Record<string, unknown> };
export type Evento = { instancia: string; dados: Dados };

export function extrair(d: Dados) {
  const k = d.key ?? {};
  // versões novas usam identificador @lid e mandam o telefone em outro campo
  const jid = [k.remoteJid, k.remoteJidAlt, k.senderPn].find((v): v is string => typeof v === "string" && v.endsWith("@s.whatsapp.net"));
  if (!jid || typeof k.id !== "string") return null;
  const m = (d.message ?? {}) as { conversation?: string; extendedTextMessage?: { text?: string }; imageMessage?: { caption?: string } };
  const texto = m.conversation ?? m.extendedTextMessage?.text ?? m.imageMessage?.caption ?? "[áudio, foto ou outro anexo]";
  return { id: k.id, telefone: jid.split("@")[0].split(":")[0], nome: d.pushName ?? "", texto, deMim: k.fromMe === true };
}

/** Processa a fila. Chamado no webhook e de novo pelo cron para o que falhou. */
export async function processarFila(instancia?: string) {
  const sb = servico();
  let q = sb.from("webhook_fila").select("id, instancia, dados, tentativas").is("processado_em", null).lt("tentativas", 5).order("id").limit(50);
  if (instancia) q = q.eq("instancia", instancia);
  const { data } = await q;
  for (const item of data ?? []) {
    const m = extrair(item.dados as Dados);
    const erro = m
      ? (await sb.rpc("receber_mensagem", { p_instancia: item.instancia, p_mensagem_id: m.id, p_telefone: m.telefone, p_nome: m.deMim ? "" : m.nome, p_texto: m.texto, p_de_mim: m.deMim })).error
      : null;
    await sb.from("webhook_fila").update(erro
      ? { tentativas: item.tentativas + 1, erro: erro.message.slice(0, 300) }
      : { processado_em: new Date().toISOString(), erro: null, dados: {} }).eq("id", item.id);
  }
}
