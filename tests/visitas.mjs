// Visita na loja oficial, pelos dois lados. Só local, após `supabase db reset && npm run seed`.
import { mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";

const BASE = process.env.BASE || "http://localhost:3100";
if (!/localhost|127\.0\.0\.1/.test(BASE)) throw new Error("Só em ambiente local");
const PASTA = process.env.SAIDA || join(tmpdir(), "san-visitas");
mkdirSync(PASTA, { recursive: true });
const run = Date.now().toString().slice(-6);
const browser = await chromium.launch({ channel: process.env.CANAL || "msedge" });
const erros = [];
async function pessoa(largura) {
  const ctx = await browser.newContext({ viewport: { width: largura, height: 844 }, locale: "pt-BR", acceptDownloads: true });
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  p.on("pageerror", (e) => erros.push(`${p.url()} ${e.message}`));
  p.on("console", (m) => m.type() === "error" && erros.push(`${p.url()} ${m.text().slice(0, 200)}`));
  return p;
}
const ver = (p, t) => p.getByText(t).first().waitFor();
const botao = (p, n) => p.getByRole("button", { name: n }).first();
const resumo = (p, t) => p.locator("summary", { hasText: t }).first();
async function tela(p, nome) {
  await p.screenshot({ path: join(PASTA, `${nome}.png`), fullPage: true });
  const s = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (s > 1) throw new Error(`rolagem horizontal de ${s}px em ${nome}`);
  console.log("OK   ", nome);
}
async function entrar(p, email, senha) {
  await p.goto(`${BASE}/entrar`);
  await p.locator("form").first().getByLabel("E-mail").fill(email);
  await p.locator("form").first().getByLabel("Senha").fill(senha);
  await botao(p, "Entrar").click();
  await p.waitForURL(/painel/);
}
// próximo dia de segunda a sábado, a partir de 3 dias
const dia = (mais) => {
  const d = new Date(Date.now() + mais * 86_400_000 - 3 * 3600_000);
  if (d.getUTCDay() === 0) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};

try {
  const loja = await pessoa(390);
  await entrar(loja, "loja@demo.test", "demo-local-123");

  const c = await pessoa(320);
  await c.goto(`${BASE}/entrar`);
  await c.getByText("Criar conta grátis").click();
  const f = c.locator("form").nth(1);
  await f.getByLabel("Seu nome").fill("Vera Visitante");
  await f.getByLabel("E-mail").fill(`vera${run}@demo.test`);
  await f.getByLabel("WhatsApp com DDD").fill(`618${run}11`);
  await f.getByLabel(/^Senha/).fill("teste-local-123");
  await f.getByLabel("Repita a senha").fill("teste-local-123");
  await f.getByRole("checkbox").check();
  await botao(f, "Criar conta").click();
  await c.waitForURL(/painel/);

  await c.goto(`${BASE}/?q=polo`);
  await c.locator('a[href^="/anuncio/"]').first().click();
  await resumo(c, "Agendar visita na loja").click();
  const form = c.locator("form", { has: c.getByRole("button", { name: "Pedir visita" }) });
  await form.getByLabel("Dia").fill(dia(3));
  await form.getByLabel("Horário").selectOption("10:00");
  await form.getByRole("checkbox").check();
  await tela(c, "agendar-320");
  await botao(form, "Pedir visita").click();
  await c.waitForURL(/\/visitas$/);
  await ver(c, "Aguardando a loja");
  await tela(c, "visitas-comprador-320");

  await loja.goto(`${BASE}/painel`);
  await loja.getByRole("link", { name: /Visitas \(1 a confirmar\)/ }).click();
  await ver(loja, "Aguardando você");
  await ver(loja, "Vera");
  await botao(loja, "Confirmar visita").click();
  await ver(loja, "Visita confirmada. O comprador foi avisado.");
  await tela(loja, "visitas-loja-390");

  await c.reload();
  await ver(c, "Confirmada");
  const baixar = c.waitForEvent("download");
  await c.getByRole("link", { name: "Pôr na agenda do celular" }).click();
  const texto = await (await import("node:fs/promises")).readFile(await (await baixar).path(), "utf8");
  if (!/BEGIN:VALARM[\s\S]*TRIGGER:-P1D[\s\S]*TRIGGER:-PT2H/.test(texto)) throw new Error("agenda sem os lembretes");
  console.log("OK    agenda com lembretes");

  await c.getByRole("link", { name: "Abrir chat" }).click();
  await ver(c, /Visita confirmada: \d\d\/\d\d\/\d{4}/);
  await c.goto(`${BASE}/visitas`);
  await resumo(c, "Remarcar").click();
  await c.getByLabel("Dia").fill(dia(5));
  await c.getByLabel("Horário").selectOption("15:30");
  await botao(c, "Pedir novo horário").click();
  await ver(c, "Novo horário enviado.");
  await ver(c, "Aguardando a loja");

  await resumo(c, "Cancelar visita").click();
  await c.getByLabel("Motivo (opcional)").fill("Imprevisto no trabalho");
  await botao(c, "Confirmar cancelamento").click();
  await ver(c, "Visita cancelada. O outro lado foi avisado.");
  await ver(c, "Nenhuma visita marcada.");
  await resumo(c, /Histórico/).click();
  await ver(c, /pelo comprador: Imprevisto no trabalho/);
  await tela(c, "visitas-canceladas-320");

  await loja.goto(`${BASE}/painel`);
  await ver(loja, /cancelou a visita/);
  console.log("\nVisita conferida pelos dois lados.");
} catch (e) {
  console.log("FALHA", e.message.split("\n").slice(0, 5).join(" | "));
  process.exitCode = 1;
}
await browser.close();
console.log(erros.length ? `Erros de console:\n${erros.join("\n")}` : "Sem erros de console.");
if (erros.length) process.exitCode = 1;
