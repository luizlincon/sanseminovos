"use server";
import { createHash } from "node:crypto";
import { redirect } from "next/navigation";
import { cookies, headers } from "next/headers";
import { z } from "zod";
import { exigirLogin, usuario, voltar } from "@/lib/sessao";
import { SITE } from "@/lib/marca";
import { digitos } from "@/lib/documentos";
import { servico } from "@/lib/supabase/server";

const destino = (v: FormDataEntryValue | null) => {
  const s = String(v ?? "");
  return /^\/(?![\/\\])[\w\-\/]*$/.test(s) ? s : "/painel";
};
const cred = z.object({ email: z.email(), senha: z.string().min(8).max(72) });

/** Freia força bruta e cadastro em massa, por IP (e por e-mail quando informado). */
async function liberado(acao: string, max: number, segundos: number, extra = "") {
  const h = await headers();
  const ip = h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",").pop()?.trim() ?? "local";
  const chave = `${acao}:${createHash("sha256").update(`${ip}|${extra.toLowerCase()}`).digest("hex").slice(0, 32)}`;
  return !(await servico().rpc("limitar_acao", { p_chave: chave, p_max: max, p_segundos: segundos })).error;
}

const guardarEmail = async (email: string) => (await cookies()).set("confirmar", email, { maxAge: 3600, path: "/", httpOnly: true, sameSite: "lax", secure: SITE.startsWith("https") });

export async function reenviarConfirmacao() {
  const email = z.email().safeParse((await cookies()).get("confirmar")?.value);
  if (!email.success) redirect("/entrar");
  if (!(await liberado("reenvio", 3, 3600, email.data))) await voltar("/confirmar-email", "Já reenviamos algumas vezes. Aguarde uma hora.", "erro");
  const { sb } = await usuario();
  const { error } = await sb.auth.resend({ type: "signup", email: email.data!, options: { emailRedirectTo: `${SITE}/auth/callback` } });
  await voltar("/confirmar-email", error ? "Não deu para reenviar agora. Aguarde um minuto e tente de novo." : "E-mail reenviado.", error ? "erro" : "ok");
}
export async function entrar(form: FormData) {
  const p = cred.safeParse(Object.fromEntries(form));
  if (!p.success) await voltar("/entrar", "Informe e-mail e senha com 8 caracteres ou mais.", "erro");
  if (!(await liberado("login", 10, 600, p.data!.email))) await voltar("/entrar", "Muitas tentativas. Aguarde 10 minutos.", "erro");
  const { sb } = await usuario();
  const { error } = await sb.auth.signInWithPassword({ email: p.data!.email, password: p.data!.senha });
  if (error?.code === "email_not_confirmed") {
    await guardarEmail(p.data!.email);
    await voltar("/confirmar-email", "Você ainda não confirmou o e-mail. Clique no link que enviamos.", "erro");
  }
  if (error) await voltar("/entrar", "E-mail ou senha incorretos.", "erro");
  redirect(destino(form.get("volta")));
}
export async function cadastrar(form: FormData) {
  if (form.get("site")) redirect("/entrar"); // campo invisível: só robô preenche
  const p = z.object({
    nome: z.string().trim().min(2).max(120), email: z.email(),
    telefone: z.string().transform(digitos).pipe(z.string().min(10).max(11)),
    senha: z.string().min(8).max(72).regex(/[A-Za-z]/).regex(/\d/),
    confirmar: z.string(), termos: z.literal("on"),
  }).refine((d) => d.senha === d.confirmar, { path: ["confirmar"] }).safeParse(Object.fromEntries(form));
  if (!p.success) {
    const campo = String(p.error.issues[0].path[0]);
    await voltar("/entrar", { senha: "A senha precisa de 8 caracteres ou mais, com letras e números.", confirmar: "As senhas não são iguais.", telefone: "Informe o WhatsApp com DDD.", termos: "É preciso aceitar a política de privacidade." }[campo] ?? "Confira nome e e-mail.", "erro");
  }
  const d = p.data!;
  if (!(await liberado("cadastro", 5, 3600))) await voltar("/entrar", "Muitos cadastros deste aparelho. Tente mais tarde.", "erro");
  const { sb } = await usuario();
  const { data, error } = await sb.auth.signUp({ email: d.email, password: d.senha, options: { data: { nome: d.nome }, emailRedirectTo: `${SITE}/auth/callback` } });
  if (error?.code === "over_email_send_rate_limit") await voltar("/entrar", "O envio de e-mails está no limite agora. Tente de novo em uma hora.", "erro");
  if (error) await voltar("/entrar", "Não foi possível criar a conta. Se já tem cadastro, entre ou recupere a senha.", "erro");
  if (data.user) await servico().from("usuarios").update({ telefone: `55${d.telefone}` }).eq("id", data.user.id);
  if (!data.session) {
    await guardarEmail(d.email);
    await voltar("/confirmar-email", "Conta criada. Agora confirme o seu e-mail para entrar.");
  }
  redirect(destino(form.get("volta")));
}
export async function recuperar(form: FormData) {
  const email = z.email().safeParse(form.get("email"));
  if (email.success && (await liberado("recuperar", 3, 3600, email.data))) {
    const { sb } = await usuario();
    await sb.auth.resetPasswordForEmail(email.data, { redirectTo: `${SITE}/auth/callback?para=/redefinir-senha` });
  }
  await voltar("/entrar", "Se o e-mail existir, você receberá o link de recuperação.");
}
export async function redefinir(form: FormData) {
  const { sb } = await exigirLogin();
  const senha = String(form.get("senha") ?? "");
  if (senha.length < 8 || !/[A-Za-z]/.test(senha) || !/\d/.test(senha) || (await sb.auth.updateUser({ password: senha })).error) await voltar("/redefinir-senha", "Use uma senha nova com 8 caracteres ou mais, com letras e números.", "erro");
  await voltar("/painel", "Senha alterada.");
}
export async function sair() {
  const { sb } = await usuario();
  await sb.auth.signOut();
  redirect("/");
}
