import { NextResponse, type NextRequest } from "next/server";
import { tokenValido } from "@/lib/evolution";
import { servico } from "@/lib/supabase/server";
import { extrair, processarFila } from "@/lib/webhook";

export async function POST(req: NextRequest) {
  if (Number(req.headers.get("content-length") ?? 0) > 262_144) return new NextResponse(null, { status: 413 });
  const bruto = await req.text();
  if (bruto.length > 262_144) return new NextResponse(null, { status: 413 });
  // valida o token antes de parsear o corpo inteiro
  const instanciaBruta = bruto.match(/"instance"\s*:\s*"([^"]{1,120})"/)?.[1] ?? "";
  if (!instanciaBruta || !tokenValido(instanciaBruta, req.headers.get("x-webhook-token"))) return new NextResponse(null, { status: 401 });
  let corpo: { event?: string; instance?: string; data?: unknown };
  try {
    corpo = JSON.parse(bruto);
  } catch {
    return new NextResponse(null, { status: 400 });
  }
  const instancia = typeof corpo?.instance === "string" ? corpo.instance : "";
  if (!instancia || !tokenValido(instancia, req.headers.get("x-webhook-token"))) return new NextResponse(null, { status: 401 });

  const sb = servico();
  const evento = String(corpo.event).toLowerCase().replace("_", ".");
  if (evento === "connection.update") {
    const estado = (corpo.data as { state?: string })?.state;
    const status = estado === "open" ? "conectado" : estado === "connecting" ? "pareando" : "desconectado";
    await sb.from("whatsapp_instancias").update({ status, ...(status === "conectado" ? { conectado_em: new Date().toISOString(), ultimo_erro: null } : {}) }).eq("nome_instancia", instancia);
  } else if (evento === "messages.upsert") {
    for (const dados of [corpo.data].flat().slice(0, 50)) {
      const m = extrair((dados ?? {}) as Parameters<typeof extrair>[0]);
      if (!m) continue;
      const { error } = await sb.from("webhook_fila").upsert({ instancia, mensagem_id: m.id, dados }, { onConflict: "instancia,mensagem_id", ignoreDuplicates: true });
      if (error) return new NextResponse(null, { status: 500 }); // a Evolution reenvia
    }
    await processarFila(instancia);
  }
  return NextResponse.json({ ok: true });
}
