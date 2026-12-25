import { NextResponse, type NextRequest } from "next/server";
import { usuario } from "@/lib/sessao";

export async function GET(_: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { sb, user } = await usuario();
  if (!user) return new NextResponse(null, { status: 401 });
  // RLS: só devolve cliente do próprio vendedor
  const { data } = await sb.from("clientes_crm").select("*, interacoes(*), tarefas_lembretes(*), historico_etapas(*), cliente_anuncios(*), whatsapp_envios(*)").eq("id", id).maybeSingle();
  if (!data) return new NextResponse(null, { status: 404 });
  await sb.rpc("registrar_acesso", { p_cliente: id, p_acao: "exportou" });
  return NextResponse.json(data, { headers: { "Content-Disposition": `attachment; filename="cliente-${id}.json"`, "Cache-Control": "no-store" } });
}
