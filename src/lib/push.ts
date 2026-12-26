import "server-only";
import { sendNotification, setVapidDetails } from "web-push";
import { servico } from "./supabase/server";

/** Push só com chave VAPID configurada; sem ela, nada é enviado e nada quebra. */
export const pushConfigurado = () =>
  !!(process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY && process.env.VAPID_SUBJECT);

type Assinatura = { id: string; user_id: string; endpoint: string; p256dh: string; auth: string };

const ENDPOINT_OK = /^https:\/\/(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|push\.services\.mozilla\.com|[a-z0-9-]+\.push\.apple\.com)\/\S{1,900}$/;

async function enviarPara(assinaturas: Assinatura[], titulo: string, texto: string, url: string, tag: string) {
  if (!pushConfigurado() || !assinaturas.length) return 0;
  setVapidDetails(process.env.VAPID_SUBJECT!, process.env.VAPID_PUBLIC_KEY!, process.env.VAPID_PRIVATE_KEY!);
  let enviados = 0;
  for (const a of assinaturas) {
    if (!ENDPOINT_OK.test(a.endpoint)) continue; // linha antiga/envenenada não vira SSRF
    try {
      await sendNotification(
        { endpoint: a.endpoint, keys: { p256dh: a.p256dh, auth: a.auth } },
        JSON.stringify({ titulo, texto, url, tag }),
        { TTL: 86_400, urgency: "normal", timeout: 5000 },
      );
      enviados++;
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode;
      // assinatura morta (app removido/permissão revogada): limpa para não insistir
      if (status && [400, 401, 403, 404, 410].includes(status)) {
        await servico().from("push_assinaturas").delete().eq("id", a.id);
      }
    }
  }
  return enviados;
}

/** Alertas do comprador + notificações do lojista aguardando push. Chamado pelo cron. */
export async function enviarPushPendentes() {
  // sem chave configurada, a fila espera: marcar como enviado perderia o aviso
  if (!pushConfigurado()) return 0;
  try {
    setVapidDetails(process.env.VAPID_SUBJECT!, process.env.VAPID_PUBLIC_KEY!, process.env.VAPID_PRIVATE_KEY!);
  } catch (e) {
    console.error("push: chave VAPID inválida, fila preservada", e instanceof Error ? e.message : e);
    return 0;
  }
  const sb = servico();
  const desde = new Date(Date.now() - 7 * 86_400_000).toISOString();
  let enviados = 0;
  const { data: alertas } = await sb.from("alertas")
    .select("id, user_id, anuncio_id, texto").is("push_enviado_em", null).gte("criado_em", desde)
    .order("criado_em").limit(100);
  for (const alerta of alertas ?? []) {
    const { data: assinaturas } = await sb.from("push_assinaturas").select("*").eq("user_id", alerta.user_id);
    if (!assinaturas?.length) continue; // sem assinatura ainda: a fila espera, não marca enviado
    const { data: reivindicado } = await sb.from("alertas")
      .update({ push_enviado_em: new Date().toISOString() })
      .eq("id", alerta.id).is("push_enviado_em", null).select("id");
    if (!reivindicado?.length) continue;
    const n = await enviarPara(
      assinaturas as Assinatura[], "San Seminovos", alerta.texto,
      alerta.anuncio_id ? `/anuncio/${alerta.anuncio_id}` : "/alertas", `alerta-${alerta.id}`,
    );
    if (!n) await sb.from("alertas").update({ push_enviado_em: null }).eq("id", alerta.id);
    enviados += n;
  }
  const { data: notas } = await sb.from("notificacoes")
    .select("id, vendedor_id, cliente_id, texto").is("push_enviado_em", null).is("lida_em", null).gte("criado_em", desde)
    .order("criado_em").limit(100);
  for (const nota of notas ?? []) {
    const { data: membros } = await sb.from("membros_vendedor").select("user_id").eq("vendedor_id", nota.vendedor_id);
    const ids = (membros ?? []).map((m) => m.user_id);
    const { data: assinaturas } = ids.length
      ? await sb.from("push_assinaturas").select("*").in("user_id", ids)
      : { data: [] };
    if (!assinaturas?.length) continue;
    const { data: reivindicado } = await sb.from("notificacoes")
      .update({ push_enviado_em: new Date().toISOString() })
      .eq("id", nota.id).is("push_enviado_em", null).select("id");
    if (!reivindicado?.length) continue;
    const n = await enviarPara(
      assinaturas as Assinatura[], "San Seminovos — sua loja",
      "Você tem uma novidade na loja: lead, chat ou lembrete. Toque para ver no painel.",
      nota.cliente_id ? `/painel/crm/${nota.cliente_id}` : "/painel", `nota-${nota.id}`,
    );
    if (!n) await sb.from("notificacoes").update({ push_enviado_em: null }).eq("id", nota.id);
    enviados += n;
  }
  return enviados;
}
