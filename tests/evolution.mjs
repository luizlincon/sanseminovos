// Integração com a Evolution API local real + ataques ao webhook e ao cron.
// Uso: node --env-file=.env.local tests/evolution.mjs  (site em BASE, seed carregado)
import { createClient } from "@supabase/supabase-js";
import { createHmac } from "node:crypto";

const BASE = process.env.BASE || "http://localhost:3100";
const { NEXT_PUBLIC_SUPABASE_URL: URL_DB, EVOLUTION_API_URL: EVO, EVOLUTION_API_KEY: KEY } = process.env;
if (!/localhost|127\.0\.0\.1/.test(URL_DB + BASE + EVO)) throw new Error("Só em ambiente local");
const opt = { auth: { persistSession: false } };
const srv = createClient(URL_DB, process.env.SUPABASE_SERVICE_ROLE_KEY, opt);
const loja = createClient(URL_DB, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, opt);
const ok = (r) => { if (r.error) throw r.error; return r.data; };
let falhas = 0;
const conferir = (nome, cond, extra = "") => { console.log(cond ? "OK   " : "FALHA", nome, extra); if (!cond) falhas++; };

const s = ok(await loja.auth.signInWithPassword({ email: "loja@demo.test", password: "demo-local-123" }));
const v = ok(await loja.from("membros_vendedor").select("vendedor_id").eq("user_id", s.user.id).single()).vendedor_id;
const inst = `ss-${v.replace(/-/g, "")}`;
ok(await srv.from("whatsapp_instancias").upsert({ vendedor_id: v, nome_instancia: inst }, { onConflict: "vendedor_id", ignoreDuplicates: true }));
const token = createHmac("sha256", process.env.EVOLUTION_WEBHOOK_SECRET).update(inst).digest("hex");
const evo = async (metodo, caminho, corpo) => {
  const r = await fetch(EVO + caminho, { method: metodo, headers: { apikey: KEY, "content-type": "application/json" }, body: corpo && JSON.stringify(corpo) });
  return { status: r.status, j: await r.json().catch(() => ({})) };
};
const espera = (ms) => new Promise((r) => setTimeout(r, ms));

// mesmas chamadas que o site faz
await evo("DELETE", `/instance/delete/${inst}`);
const criada = await evo("POST", "/instance/create", { instanceName: inst, integration: "WHATSAPP-BAILEYS", qrcode: true, groupsIgnore: true });
conferir("cria instância", criada.status === 201, `HTTP ${criada.status}`);
const hook = await evo("POST", `/webhook/set/${inst}`, { webhook: { enabled: true, url: `${process.env.EVOLUTION_WEBHOOK_URL}/api/webhooks/evolution`, headers: { "x-webhook-token": token }, byEvents: false, base64: false, events: ["MESSAGES_UPSERT", "CONNECTION_UPDATE"] } });
conferir("configura webhook com token", hook.status < 300, `HTTP ${hook.status}`);
let qr = criada.j.qrcode?.base64;
for (let i = 0; !qr && i < 10; i++) { await espera(2000); qr = (await evo("GET", `/instance/connect/${inst}`)).j.base64; }
conferir("gera QR Code", !!qr?.startsWith("data:image"), qr ? `${qr.length} bytes` : "sem QR (o WhatsApp não respondeu)");
const est = await evo("GET", `/instance/connectionState/${inst}`);
conferir("estado da conexão", ["connecting", "close"].includes(est.j.instance?.state), est.j.instance?.state);

// a própria Evolution chama nosso webhook ao mudar de estado
ok(await srv.from("whatsapp_instancias").update({ status: "conectado" }).eq("vendedor_id", v));
await evo("DELETE", `/instance/logout/${inst}`);
await evo("GET", `/instance/connect/${inst}`);
let status = "conectado";
for (let i = 0; status === "conectado" && i < 15; i++) { await espera(2000); status = ok(await srv.from("whatsapp_instancias").select("status").eq("vendedor_id", v).single()).status; }
conferir("Evolution → webhook real atualiza o status", status !== "conectado", status);

const post = (corpo, cab = {}) => fetch(`${BASE}/api/webhooks/evolution`, { method: "POST", headers: { "content-type": "application/json", ...cab }, body: typeof corpo === "string" ? corpo : JSON.stringify(corpo) });
const msg = (id, texto, fone = "5561955550000") => ({ event: "messages.upsert", instance: inst, data: { key: { remoteJid: `${fone}@s.whatsapp.net`, fromMe: false, id }, pushName: "Cliente Webhook", message: { conversation: texto } } });
const id = "W" + Date.now();
conferir("webhook sem token é rejeitado", (await post(msg(id, "oi"))).status === 401);
conferir("token errado é rejeitado", (await post(msg(id, "oi"), { "x-webhook-token": "0".repeat(64) })).status === 401);
conferir("token de uma instância não vale em outra", (await post({ ...msg(id, "oi"), instance: "ss-outra" }, { "x-webhook-token": token })).status === 401);
conferir("corpo inválido não derruba", (await post("{", { "x-webhook-token": token })).status === 400);
conferir("corpo gigante é recusado", (await post("a".repeat(1_100_000), { "x-webhook-token": token })).status === 413);
await post(msg(id, "Olá <script>alert(1)</script>"), { "x-webhook-token": token });
await post(msg(id, "Olá <script>alert(1)</script>"), { "x-webhook-token": token });
const c = ok(await loja.from("clientes_crm").select("id, etapa, interacoes(tipo)").eq("telefone", "5561955550000"));
conferir("mensagem vira um cliente, registrada uma só vez", c.length === 1 && c[0].etapa === "conversando" && c[0].interacoes.length === 1);

conferir("cron sem segredo é rejeitado", (await fetch(`${BASE}/api/cron`, { method: "POST" })).status === 401);

// envio com a instância sem celular pareado: tem de registrar o erro e reagendar
ok(await loja.from("clientes_crm").update({ consentimento_em: new Date().toISOString(), consentimento_origem: "balcao" }).eq("id", c[0].id));
ok(await srv.from("whatsapp_instancias").update({ status: "conectado", hora_inicio: 7, hora_fim: 21 }).eq("vendedor_id", v));
const eid = ok(await loja.rpc("enfileirar_envio", { p_cliente: c[0].id, p_texto: "Oi {nome}", p_quando: new Date(0).toISOString() }));
// o horário comercial pode estar fechado agora; como lembrete interno o envio ignora a janela
ok(await srv.from("whatsapp_envios").update({ destino: "lojista" }).eq("id", eid));
const cron = await fetch(`${BASE}/api/cron`, { method: "POST", headers: { authorization: `Bearer ${process.env.CRON_SECRET}` } });
const res = await cron.json();
const envio = ok(await loja.from("whatsapp_envios").select("status, tentativas, erro").eq("id", eid).single());
const incerto = /Sem confirmação/.test(envio.erro ?? "");
conferir("falha de envio fica registrada, sem reenvio quando incerta", envio.tentativas === 1 && envio.status === (incerto ? "erro" : "na_fila"), `${JSON.stringify(res)} ${envio.erro}`);
ok(await srv.from("whatsapp_instancias").update({ status: "desconectado" }).eq("vendedor_id", v));
ok(await loja.rpc("cancelar_envio", { p_id: eid }));
conferir("site segue no ar com WhatsApp desconectado", (await fetch(BASE)).status === 200);

await evo("DELETE", `/instance/logout/${inst}`);
await evo("DELETE", `/instance/delete/${inst}`);
console.log(falhas ? `${falhas} falha(s)` : "Integração conferida.");
process.exit(falhas ? 1 : 0);
