import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { banco } from "@/lib/supabase/server";
import { SITE } from "@/lib/marca";
import { agendaICS } from "@/lib/visitas";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const id = z.uuid().safeParse((await params).id);
  if (!id.success) return new NextResponse(null, { status: 404 });
  // a política do banco só devolve a visita para o comprador ou para a loja
  const { data: v } = await (await banco()).from("visitas").select("id, quando, veiculo, loja, endereco, status").eq("id", id.data).maybeSingle();
  if (!v || (v.status !== "pendente" && v.status !== "confirmada")) return new NextResponse(null, { status: 404 });
  return new NextResponse(agendaICS(v, `${SITE}/visitas`), {
    headers: { "content-type": "text/calendar; charset=utf-8", "content-disposition": 'attachment; filename="visita-san-seminovos.ics"', "cache-control": "no-store" },
  });
}
