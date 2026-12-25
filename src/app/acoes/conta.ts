"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { exigirLogin, usuario, voltar } from "@/lib/sessao";
import { SITE } from "@/lib/marca";

const destino = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "");
  return /^\/(?![\/\\])[\w\-\/]*$/.test(s) ? s : "/painel";
};
const cred = z.object({ email: z.email(), senha: z.string().min(8).max(72) });

export async function entrar(form: FormData) {
  const p = cred.safeParse(Object.fromEntries(form));
  if (!p.success) await voltar("/entrar", "Informe e-mail e senha com 8 caracteres ou mais.", "erro");
  const { sb } = await usuario();
  const { error } = await sb.auth.signInWithPassword({ email: p.data!.email, password: p.data!.senha });
  if (error) await voltar("/entrar", "E-mail ou senha incorretos.", "erro");
  redirect(destino(form.get("volta")));
}
export async function cadastrar(form: FormData) {
  const p = cred.extend({ nome: z.string().trim().min(2).max(120), termos: z.literal("on") }).safeParse(Object.fromEntries(form));
  if (!p.success) await voltar("/entrar", "Preencha nome, e-mail, senha (8+) e aceite os termos.", "erro");
  const { sb } = await usuario();
  const { data, error } = await sb.auth.signUp({ email: p.data!.email, password: p.data!.senha, options: { data: { nome: p.data!.nome }, emailRedirectTo: `${SITE}/auth/callback` } });
  if (error) await voltar("/entrar", "Não foi possível criar a conta. Se já tem cadastro, entre ou recupere a senha.", "erro");
  if (!data.session) await voltar("/entrar", "Enviamos um link de confirmação para o seu e-mail.");
  redirect(destino(form.get("volta")));
}
export async function recuperar(form: FormData) {
  const email = z.email().safeParse(form.get("email"));
  if (email.success) {
    const { sb } = await usuario();
    await sb.auth.resetPasswordForEmail(email.data, { redirectTo: `${SITE}/auth/callback?para=/redefinir-senha` });
  }
  await voltar("/entrar", "Se o e-mail existir, você receberá o link de recuperação.");
}
export async function redefinir(form: FormData) {
  const { sb } = await exigirLogin();
  const senha = String(form.get("senha") ?? "");
  if (senha.length < 8 || (await sb.auth.updateUser({ password: senha })).error) await voltar("/redefinir-senha", "Use uma senha nova com pelo menos 8 caracteres.", "erro");
  await voltar("/painel", "Senha alterada.");
}
export async function sair() {
  const { sb } = await usuario();
  await sb.auth.signOut();
  redirect("/");
}
