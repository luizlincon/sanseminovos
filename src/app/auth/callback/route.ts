import { NextResponse, type NextRequest } from "next/server";
import { banco } from "@/lib/supabase/server";
import { SITE } from "@/lib/marca";

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get("code");
  const para = req.nextUrl.searchParams.get("para") === "/redefinir-senha" ? "/redefinir-senha" : "/painel";
  const ok = code && !(await (await banco()).auth.exchangeCodeForSession(code)).error;
  return NextResponse.redirect(new URL(ok ? para : "/entrar", SITE));
}
