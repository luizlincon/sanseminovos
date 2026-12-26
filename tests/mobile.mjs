// Auditoria de celular: toda tela em 320, 360 e 390 px.
// Reprova rolagem lateral, conteúdo cortado, alvo de toque < 44px e campo com fonte < 16px (zoom no iPhone).
import { mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";

const BASE = process.env.BASE || "http://localhost:3100";
if (!/localhost|127\.0\.0\.1/.test(BASE)) throw new Error("Só em ambiente local");
const PASTA = process.env.SAIDA || join(tmpdir(), "san-mobile");
mkdirSync(PASTA, { recursive: true });
const browser = await chromium.launch({ channel: process.env.CANAL || "msedge" });
const problemas = new Map();
let telas = 0;

async function contexto(email) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, isMobile: true, hasTouch: true, locale: "pt-BR", deviceScaleFactor: 1 });
  const p = await ctx.newPage();
  if (email) {
    await p.goto(`${BASE}/entrar`);
    await p.locator("form").first().getByLabel("E-mail").fill(email);
    await p.locator("form").first().getByLabel("Senha").fill("demo-local-123");
    await p.getByRole("button", { name: "Entrar" }).click();
    await p.waitForURL(/painel/);
  }
  return p;
}
async function auditar(p, nome, url) {
  for (const w of [320, 360, 390]) {
    await p.setViewportSize({ width: w, height: 800 });
    await p.goto(BASE + url, { waitUntil: "networkidle" });
    await p.evaluate(() => document.querySelectorAll("details").forEach((d) => (d.open = true)));
    const achados = await p.evaluate((w) => {
      const r = [];
      const rotulo = (e) => `${e.tagName.toLowerCase()} "${(e.getAttribute("aria-label") || e.textContent || e.getAttribute("name") || "").trim().slice(0, 30)}"`;
      const rola = (e) => { for (let a = e.parentElement; a; a = a.parentElement) if (/auto|scroll|hidden/.test(getComputedStyle(a).overflowX) && a !== document.body) return true; return false; };
      if (document.documentElement.scrollWidth > w + 1) r.push(`rolagem lateral: ${document.documentElement.scrollWidth}px`);
      for (const e of document.querySelectorAll("body *")) {
        const s = getComputedStyle(e);
        const b = e.getBoundingClientRect();
        if (!b.width || !b.height || s.visibility === "hidden" || e.closest(".sr-only") || e.classList.contains("sr-only")) continue;
        if (b.right > w + 1 && !rola(e)) r.push(`sai da tela: ${rotulo(e)}`);
        if (/^(INPUT|SELECT|TEXTAREA)$/.test(e.tagName) && !/checkbox|radio|hidden|file/.test(e.type) && parseFloat(s.fontSize) < 16) r.push(`fonte ${s.fontSize} dá zoom: ${rotulo(e)}`);
        const alvo = e.matches("button, select, summary, input:not([type=hidden]):not([type=checkbox]):not([type=radio]), textarea, a.btn-1, a.btn-2, a.chip, header a, body > nav a, label.btn-2, label.chip");
        if (alvo && (b.height < 43.5 || b.width < 43.5)) r.push(`toque pequeno ${Math.round(b.width)}x${Math.round(b.height)}: ${rotulo(e)}`);
        if ((e.tagName === "BUTTON" || e.matches("a.chip, a.btn-1, a.btn-2")) && e.scrollWidth > e.clientWidth + 1) r.push(`texto cortado: ${rotulo(e)}`);
      }
      return r.slice(0, 8);
    }, w);
    for (const a of achados) problemas.set(`${nome}: ${a}`, w);
    if (w === 360) await p.screenshot({ path: join(PASTA, `${nome}.png`), fullPage: true });
    telas++;
  }
}
const primeiro = async (p, lista, padrao) => {
  await p.goto(BASE + lista, { waitUntil: "networkidle" });
  const h = await p.locator(`main a[href^="${padrao}"]`).evaluateAll((as, re) => as.map((a) => a.getAttribute("href")).find((h) => new RegExp(re).test(h)), `^${padrao}[0-9a-f]{8}-`);
  if (!h) throw new Error(`sem item em ${lista}`);
  return h;
};

const visitante = await contexto();
const anuncio = await primeiro(visitante, "/", "/anuncio/");
await visitante.goto(BASE + anuncio);
const loja = await visitante.locator('a[data-loja]').first().getAttribute("href");
for (const [n, u] of [["busca", "/"], ["busca-vazia", "/?q=zzzz"], ["anuncio", anuncio], ["loja", loja], ["entrar", "/entrar"], ["privacidade", "/privacidade"], ["nao-encontrado", "/nada"], ["procuro", "/procuro"], ["financiamento", "/financiamento?valor=70000"], ["comparar-vazio", "/comparar"]]) await auditar(visitante, n, u);

await visitante.goto(BASE + "/", { waitUntil: "networkidle" });
const tres = await visitante.locator('main a[href^="/anuncio/"]').evaluateAll((as) => [...new Set(as.map((a) => a.getAttribute("href").split("/").pop()))].slice(0, 3));
await auditar(visitante, "comparar-3", "/comparar?ids=" + tres.join(","));
const dono = await contexto("loja@demo.test");
const cliente = await primeiro(dono, "/painel/crm", "/painel/crm/");
const meu = await primeiro(dono, "/painel/anuncios", "/painel/anuncios/");
for (const [n, u] of [["hoje", "/painel"], ["funil", "/painel/crm"], ["funil-filtrado", "/painel/crm?etapa=novo"], ["cliente-novo", "/painel/crm/novo"], ["ficha", cliente],
  ["meus-anuncios", "/painel/anuncios"], ["desempenho", "/painel/desempenho"], ["anuncio-novo", "/painel/anuncios/novo"], ["anuncio-editar", meu], ["whatsapp", "/painel/whatsapp"], ["favoritos", "/favoritos"], ["senha", "/redefinir-senha"], ["minha-loja", "/painel/loja"], ["visitas-loja", "/painel/visitas"], ["visitas-comprador", "/visitas"], ["chat-lista", "/mensagens"]]) await auditar(dono, n, u);

const conversa = await dono.goto(BASE + "/mensagens").then(() => dono.locator('main a[href^="/mensagens/"]').first().getAttribute("href", { timeout: 3000 }).catch(() => null));
if (conversa) await auditar(dono, "chat-conversa", conversa);
const admin = await contexto("admin@demo.test");
await auditar(admin, "admin", "/admin");
await auditar(admin, "cadastro-vendedor", "/painel/cadastro");

await browser.close();
console.log(`${telas} combinações de tela e largura. Capturas em ${PASTA}`);
console.log(problemas.size ? `PROBLEMAS (${problemas.size}):\n- ${[...problemas].map(([k, w]) => `${k} (${w}px)`).join("\n- ")}` : "Nenhum problema de celular encontrado.");
process.exit(problemas.size ? 1 : 0);
