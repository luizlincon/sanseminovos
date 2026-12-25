"use server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { COOKIE, prefSchema } from "@/lib/preferencias";

export async function salvarPreferencias(form: FormData) {
  const p = prefSchema.safeParse({ ...Object.fromEntries(form), marcas: form.getAll("marcas").map(String) });
  if (!p.success) redirect("/procuro");
  // fica só no aparelho do visitante; nada vai para o banco
  (await cookies()).set(COOKIE, JSON.stringify(p.data), { maxAge: 31_536_000, sameSite: "lax", httpOnly: true, secure: process.env.NEXT_PUBLIC_SITE_URL?.startsWith("https") });
  redirect("/");
}
export async function esquecerPreferencias() {
  (await cookies()).delete(COOKIE);
  redirect("/");
}
