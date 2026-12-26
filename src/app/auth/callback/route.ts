import { NextResponse, type NextRequest } from "next/server";
import { avisar } from "@/lib/sessao";
import { banco } from "@/lib/supabase/server";
import { SITE } from "@/lib/marca";

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  const senha = req.nextUrl.searchParams.get("para") === "/redefinir-senha";
  const ok = !!code && !(await (await banco()).auth.exchangeCodeForSession(code)).error;
  if (ok) {
    if (!senha) await avisar("E-mail confirmado. Sua conta está pronta.");
    return NextResponse.redirect(new URL(senha ? "/redefinir-senha" : "/painel", SITE));
  }
  // link aberto em outro aparelho: o e-mail já foi confirmado, só falta entrar
  if (senha) await avisar("Abra o link no mesmo navegador em que pediu a troca de senha.", "erro");
  else if (code) await avisar("E-mail confirmado. Agora entre com a sua senha.");
  else await avisar("Esse link venceu ou já foi usado. Tente entrar ou peça um novo.", "erro");
  return NextResponse.redirect(new URL("/entrar", SITE));
}
