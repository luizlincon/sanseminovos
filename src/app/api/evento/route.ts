import { createHash, randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { usuario } from "@/lib/sessao";
import { servico } from "@/lib/supabase/server";

const corpo = z.object({
  t: z.enum(["visita", "loja", "foto", "whatsapp", "compartilhar", "tempo"]),
  a: z.uuid().optional(), s: z.string().max(60).optional(), seg: z.number().int().min(0).max(86_400).optional(),
});
const vazio = () => new NextResponse(null, { status: 204 });

export async function POST(req: NextRequest) {
  if ((req.headers.get("sec-fetch-site") ?? "same-origin") !== "same-origin") return vazio();
  if (/bot|crawl|spider|preview|facebookexternalhit/i.test(req.headers.get("user-agent") ?? "")) return vazio();
  const texto = await req.text();
  if (texto.length > 500) return vazio();
  let dados: unknown;
  try {
    dados = JSON.parse(texto);
  } catch {
    return vazio();
  }
  const p = corpo.safeParse(dados);
  if (!p.success || (!p.data.a && !p.data.s)) return vazio();
  // identificador aleatório do navegador: conta pessoas diferentes sem saber quem são
  const salvo = req.cookies.get("visitante")?.value;
  const visitante = salvo && z.uuid().safeParse(salvo).success ? salvo : randomUUID();
  const ip = req.headers.get("x-real-ip") ?? req.headers.get("x-forwarded-for")?.split(",").pop()?.trim() ?? "local";
  const { user } = await usuario();
  await servico().rpc("registrar_evento", {
    p_tipo: p.data.t, p_visitante: visitante, p_chave_taxa: createHash("sha256").update(ip).digest("hex").slice(0, 32),
    p_anuncio: p.data.a ?? null, p_slug: p.data.s ?? null, p_segundos: Math.min(p.data.seg ?? 0, 1800), p_user: user?.id ?? null,
  });
  const res = vazio();
  if (visitante !== salvo) res.cookies.set("visitante", visitante, { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" && req.nextUrl.protocol === "https:", maxAge: 60 * 60 * 24 * 365, path: "/" });
  return res;
}
