import "server-only";
import { redirect } from "next/navigation";
import { cookies } from "next/headers";
import { banco } from "./supabase/server";

export async function usuario() {
  const sb = await banco();
  const { data } = await sb.auth.getUser();
  return { sb, user: data.user };
}
export async function exigirLogin() {
  const s = await usuario();
  if (!s.user) redirect("/entrar");
  return { sb: s.sb, user: s.user };
}
export async function exigirVendedor() {
  const { sb, user } = await exigirLogin();
  const { data: m } = await sb.from("membros_vendedor").select("vendedor_id").eq("user_id", user.id).maybeSingle();
  if (!m) redirect("/painel/cadastro");
  const { data: vendedor } = await sb.from("vendedores").select("*").eq("id", m.vendedor_id).single();
  if (!vendedor || vendedor.status === "banido") redirect("/conta-bloqueada");
  return { sb, user, vendedor };
}
export async function exigirAdmin() {
  const { sb, user } = await exigirLogin();
  const { data } = await sb.from("usuarios").select("is_admin").eq("id", user.id).single();
  if (!data?.is_admin) redirect("/");
  return { sb, user };
}

/** Aviso de uma única navegação, em cookie (não dá para forjar por link). */
export async function avisar(texto: string, tipo: "ok" | "erro" = "ok") {
  (await cookies()).set("aviso", JSON.stringify({ texto, tipo }), { maxAge: 30, path: "/", sameSite: "lax" });
}
export async function voltar(para: string, texto: string, tipo: "ok" | "erro" = "ok"): Promise<never> {
  await avisar(texto, tipo);
  redirect(para);
}
/** Só mostra ao usuário mensagens escritas por nós (raise exception). */
export const msgErro = (e: { code?: string; message?: string } | null) =>
  e?.code === "P0001" ? e.message! : e?.code === "23505" ? "Já existe um cadastro com esses dados." : "Não foi possível concluir. Confira os dados e tente de novo.";
export async function conferir(r: { error: { code?: string; message?: string } | null }, para: string) {
  if (r.error) await voltar(para, msgErro(r.error), "erro");
}

/** Marca nos cards quais anúncios a pessoa já achou "tá bonito" 👌🏼. */
export async function marcarTaBonito<T extends { id: string }>(itens: T[]) {
  const { sb, user } = await usuario();
  if (!user || !itens.length) return { logado: !!user, itens: itens.map((a) => ({ ...a, ta_bonito_meu: false })) };
  const { data } = await sb.from("ta_bonito").select("anuncio_id").in("anuncio_id", itens.map((a) => a.id));
  const meus = new Set((data ?? []).map((x) => x.anuncio_id as string));
  return { logado: true, itens: itens.map((a) => ({ ...a, ta_bonito_meu: meus.has(a.id) })) };
}
