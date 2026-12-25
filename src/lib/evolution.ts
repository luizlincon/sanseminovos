import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { SITE } from "./marca";

export const configurada = () => !!(process.env.EVOLUTION_API_URL && process.env.EVOLUTION_API_KEY && process.env.EVOLUTION_WEBHOOK_SECRET);
/** Cada instância tem o próprio token: vazar um não permite forjar as outras. */
export const tokenWebhook = (instancia: string) => createHmac("sha256", process.env.EVOLUTION_WEBHOOK_SECRET!).update(instancia).digest("hex");
export function tokenValido(instancia: string, recebido: string | null) {
  if (!process.env.EVOLUTION_WEBHOOK_SECRET || !recebido) return false;
  const a = Buffer.from(tokenWebhook(instancia));
  const b = Buffer.from(recebido);
  return a.length === b.length && timingSafeEqual(a, b);
}

async function chamar(metodo: string, caminho: string, corpo?: unknown) {
  if (!configurada()) throw new Error("Evolution API não configurada");
  const r = await fetch(`${process.env.EVOLUTION_API_URL}${caminho}`, {
    method: metodo,
    headers: { apikey: process.env.EVOLUTION_API_KEY!, "Content-Type": "application/json" },
    body: corpo ? JSON.stringify(corpo) : undefined,
    signal: AbortSignal.timeout(15_000),
    cache: "no-store",
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(`Evolution respondeu ${r.status}`);
  return j;
}

const webhook = (instancia: string) => ({
  enabled: true,
  url: `${process.env.EVOLUTION_WEBHOOK_URL || SITE}/api/webhooks/evolution`,
  headers: { "x-webhook-token": tokenWebhook(instancia) },
  byEvents: false,
  base64: false,
  events: ["MESSAGES_UPSERT", "CONNECTION_UPDATE"],
});

export async function parear(instancia: string): Promise<string | null> {
  const criada = await chamar("POST", "/instance/create", { instanceName: instancia, integration: "WHATSAPP-BAILEYS", qrcode: true, groupsIgnore: true }).catch(() => null);
  await chamar("POST", `/webhook/set/${instancia}`, { webhook: webhook(instancia) });
  if (criada?.qrcode?.base64) return criada.qrcode.base64;
  const r = await chamar("GET", `/instance/connect/${instancia}`);
  return r.base64 ?? null;
}
export const estado = async (instancia: string): Promise<string> => (await chamar("GET", `/instance/connectionState/${instancia}`)).instance?.state ?? "close";
export const desconectar = (instancia: string) => chamar("DELETE", `/instance/logout/${instancia}`);
export const enviarTexto = (instancia: string, numero: string, texto: string) => chamar("POST", `/message/sendText/${instancia}`, { number: numero, text: texto });
