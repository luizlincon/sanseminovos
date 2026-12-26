"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { deLocal } from "@/lib/formato";
import { conferir, exigirLogin, usuario, voltar } from "@/lib/sessao";
import { HORARIOS } from "@/lib/visitas";

const momento = z.object({ dia: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), hora: z.enum(HORARIOS as [string, ...string[]]) });
const lerMomento = (f: FormData) => {
  const p = momento.safeParse(Object.fromEntries(f));
  if (!p.success) return null;
  const d = new Date(`${p.data.dia}T${p.data.hora}:00-03:00`);
  return Number.isNaN(d.getTime()) ? null : deLocal(`${p.data.dia}T${p.data.hora}`);
};

export async function agendarVisita(anuncio: string, form: FormData) {
  const id = z.uuid().parse(anuncio);
  const { sb, user } = await usuario();
  if (!user) redirect(`/entrar?volta=/anuncio/${id}`);
  const quando = lerMomento(form);
  if (!quando) await voltar(`/anuncio/${id}`, "Escolha o dia e o horário da visita.", "erro");
  await conferir(await sb.rpc("agendar_visita", {
    p_anuncio: id, p_quando: quando, p_telefone: String(form.get("telefone") ?? ""), p_consentiu: form.get("consentiu") === "on", p_obs: String(form.get("obs") ?? ""),
  }), `/anuncio/${id}`);
  await voltar("/visitas", "Pedido enviado. A loja vai confirmar o horário.");
}

/** `volta` é escolhida entre duas telas fixas: nada vindo do navegador vira redirecionamento. */
export async function responderVisita(id: string, acao: "confirmar" | "recusar" | "cancelar", daLoja: boolean, form: FormData) {
  const { sb } = await exigirLogin();
  const volta = daLoja ? "/painel/visitas" : "/visitas";
  const a = z.enum(["confirmar", "recusar", "cancelar"]).parse(acao);
  await conferir(await sb.rpc("responder_visita", { p_id: z.uuid().parse(id), p_acao: a, p_motivo: String(form.get("motivo") ?? "") }), volta);
  await voltar(volta, { confirmar: "Visita confirmada. O comprador foi avisado.", recusar: "Pedido recusado. O comprador foi avisado.", cancelar: "Visita cancelada. O outro lado foi avisado." }[a]);
}

export async function remarcarVisita(id: string, form: FormData) {
  const { sb } = await exigirLogin();
  const quando = lerMomento(form);
  if (!quando) await voltar("/visitas", "Escolha o novo dia e horário.", "erro");
  await conferir(await sb.rpc("remarcar_visita", { p_id: z.uuid().parse(id), p_quando: quando }), "/visitas");
  await voltar("/visitas", "Novo horário enviado. A loja vai confirmar.");
}

export async function desfechoVisita(id: string, desfecho: "compareceu" | "faltou") {
  const { sb } = await exigirLogin();
  await conferir(await sb.rpc("registrar_desfecho_visita", { p_id: z.uuid().parse(id), p_desfecho: z.enum(["compareceu", "faltou"]).parse(desfecho) }), "/painel/visitas");
  await voltar("/painel/visitas", desfecho === "compareceu" ? "Visita registrada como comparecida." : "Falta registrada. O cérebro sugere remarcar na ficha do cliente.");
}
