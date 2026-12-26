import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { configurada, enviarTexto } from "@/lib/evolution";
import { servico } from "@/lib/supabase/server";
import { processarFila } from "@/lib/webhook";
import { enviarPushPendentes } from "@/lib/push";

function autorizado(req: NextRequest) {
  const s = process.env.CRON_SECRET;
  if (!s) return false;
  const a = Buffer.from(`Bearer ${s}`);
  const b = Buffer.from(req.headers.get("authorization") ?? "");
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function POST(req: NextRequest) {
  if (!autorizado(req)) return new NextResponse(null, { status: 401 });
  const sb = servico();
  const falhas: string[] = [];
  const etapa = async (nome: string, fn: () => PromiseLike<{ error?: { message: string } | null; data?: unknown }>) => {
    try { const r = await fn(); if (r.error) falhas.push(`${nome}: ${r.error.message}`); return r.data; }
    catch (e) { falhas.push(`${nome}: ${e instanceof Error ? e.message : "falha"}`); return undefined; }
  };
  const lembretes = (await etapa("lembretes", () => sb.rpc("processar_lembretes")) as number | undefined) ?? 0;
  await etapa("visitas", () => sb.rpc("lembrar_visitas"));
  let enviados = 0, erros = 0;
  await etapa("fila", async () => { await processarFila(); return {}; });
  // sem Evolution a fila apenas espera; lembretes do painel continuam funcionando
  if (configurada()) {
    await etapa("regras", () => sb.rpc("aplicar_regras"));
    const { data } = await sb.rpc("reservar_envios");
    for (const e of (data ?? []) as { id: string; nome_instancia: string; telefone: string; texto: string }[]) {
      try {
        await enviarTexto(e.nome_instancia, e.telefone, e.texto);
        await sb.rpc("concluir_envio", { p_id: e.id, p_ok: true });
        enviados++;
      } catch (err) {
        // tempo esgotado: a mensagem pode ter saído; não reenviar
        const incerto = err instanceof Error && err.name === "TimeoutError";
        await sb.rpc("concluir_envio", { p_id: e.id, p_ok: false, p_erro: incerto ? "Sem confirmação de envio; confira a conversa" : err instanceof Error ? err.message : "falha", p_incerto: incerto });
        erros++;
      }
    }
  }
  const push = await enviarPushPendentes().catch((e) => { console.error("push no cron", e); return 0; });
  if (falhas.length) console.error("cron com falhas", falhas);
  return NextResponse.json({ lembretes, enviados, erros, push, falhas }, { status: falhas.length ? 207 : 200 });
}
