"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { numeroBR } from "@/lib/numero";
import { conferir, exigirLogin, msgErro, usuario, voltar } from "@/lib/sessao";

export async function iniciarChat(anuncio: string, form: FormData) {
  const id = z.uuid().parse(anuncio);
  const { sb, user } = await usuario();
  if (!user) redirect(`/entrar?volta=/anuncio/${id}`);
  const r = await sb.rpc("iniciar_conversa", {
    p_anuncio: id, p_texto: String(form.get("texto") ?? ""), p_telefone: String(form.get("telefone") ?? ""), p_consentiu: form.get("consentiu") === "on",
    p_pagamento: String(form.get("pagamento") ?? ""), p_orcamento: numeroBR(String(form.get("orcamento") ?? "")), p_troca: String(form.get("troca") ?? ""),
  });
  await conferir(r, `/anuncio/${id}`);
  redirect(`/mensagens/${r.data}`);
}
export async function responder(conversa: string, texto: string): Promise<{ erro?: string }> {
  const { sb } = await exigirLogin();
  const { error } = await sb.rpc("enviar_chat", { p_conversa: z.uuid().parse(conversa), p_texto: texto });
  if (error) return { erro: msgErro(error) };
  revalidatePath(`/mensagens/${conversa}`);
  return {};
}
export async function salvarSaudacao(form: FormData) {
  const { sb, user } = await exigirLogin();
  const { data: m } = await sb.from("membros_vendedor").select("vendedor_id").eq("user_id", user.id).single();
  await conferir(await sb.from("vendedores").update({ saudacao_chat: String(form.get("saudacao") ?? "").trim().slice(0, 500) }).eq("id", m!.vendedor_id), "/painel/loja");
  await voltar("/painel/loja", "Saudação salva.");
}
