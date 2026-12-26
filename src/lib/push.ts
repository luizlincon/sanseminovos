import "server-only";
import webpush from "web-push";
import { servico } from "./supabase/server";

/** Push só com chave VAPID configurada; sem ela, nada é enviado e nada quebra. */
export const pushConfigurado = () =>
  !!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY && process.env.VAPID_SUBJECT);

type Assinatura = { id: string; user_id: string; endpoint: string; p256dh: string; auth: string };

async function enviarPara(assinaturas: Assinatura[], titulo: string, texto: string, url: string, tag: string) {
  if (!pushConfigurado() || !assinaturas.length) return 0;
  webpush.setVapidDetails(process.env.VAPID_SUBJECT!, process.env.VAPID_PUBLIC_KEY!, process.env.VAPID_PRIVATE_KEY!);
  let enviados = 0;
  for (const a of assinaturas) {
    try {
      await webpush.sendNotification(
        { endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } },
        JSON.stringify({ titulo, texto, url, tag }),
        { TTL: 86_400, urgency: "normal" },
      );
      enviados++;
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode;
      // assinatura morta (app removido/permissão revogada): limpa para não insistir
      if (status === 404 || status === 410) {
        await servico().from("push_assinaturas").delete().eq("id", a.id);
      }
    }
  }
  return enviados;
}

/** Alertas do comprador + notificações do lojista aguardando push. Chamado pelo cron. */
export async function enviarPushPendentes() {
  const sb = servico();
  let enviados = 0;
  const { data: alertas } = await sb.from("alertas")
    .select("id, user_id, anuncio_id, texto").is("push_enviado_em", null)
    .order("criado_em").limit(100);
  for (const alerta of alertas ?? []) {
    const { data: assinaturas } = await sb.from("push_assinaturas").select("*").eq("user_id", alerta.user_id);
    enviados += await enviarPara(
      (assinaturas ?? []) as Assinatura[], "San Seminovos", alerta.texto,
      alerta.anuncio_id ? `/anuncio/${alerta.anuncio_id}` : "/alertas", `alerta-${alerta.id}`,
    );
    // marca mesmo sem assinatura: alerta velho não vira spam quando a pessoa ativar depois
    await sb.from("alertas").update({ push_enviado_em: new Date().toISOString() }).eq("id", alerta.id);
  }
  const { data: notas } = await sb.from("notificacoes")
    .select("id, vendedor_id, cliente_id, texto").is("push_enviado_em", null)
    .order("criado_em").limit(100);
  for (const nota of notas ?? []) {
    const { data: membros } = await sb.from("membros_vendedor").select("user_id").eq("vendedor_id", nota.vendedor_id);
    const ids = (membros ?? []).map((m) => m.user_id);
    const { data: assinaturas } = ids.length
      ? await sb.from("push_assinaturas").select("*").in("user_id", ids)
      : { data: [] };
    enviados += await enviarPara(
      (assinaturas ?? []) as Assinatura[], "San Seminovos — sua loja", nota.texto,
      nota.cliente_id ? `/painel/crm/${nota.cliente_id}` : "/painel", `nota-${nota.id}`,
    );
    await sb.from("notificacoes").update({ push_enviado_em: new Date().toISOString() }).eq("id", nota.id);
  }
  return enviados;
}
