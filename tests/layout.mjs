// Procura texto sobre texto, texto cortado e conteúdo fora da caixa, do celular ao computador.
import { mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";

const BASE = process.env.BASE || "http://localhost:3100";
if (!/localhost|127\.0\.0\.1/.test(BASE)) throw new Error("Só em ambiente local");
const PASTA = process.env.SAIDA || join(tmpdir(), "san-layout");
mkdirSync(PASTA, { recursive: true });
const LARGURAS = [320, 390, 768, 1024, 1366];
const browser = await chromium.launch({ channel: process.env.CANAL || "msedge" });
const problemas = new Map();
let telas = 0;

async function contexto(email) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, locale: "pt-BR" });
  const p = await ctx.newPage();
  if (email) {
    await p.goto(`${BASE}/entrar`);
    await p.locator("form").first().getByLabel("E-mail").fill(email);
    await p.locator("form").first().getByLabel("Senha").fill("demo-local-123");
    await p.getByRole("button", { name: "Entrar" }).click();
    await p.waitForURL((u) => !u.pathname.startsWith("/entrar"));
  }
  return p;
}

function inspecionar() {
  const r = [];
  const W = document.documentElement.clientWidth;
  const nome = (e) => `${e.tagName.toLowerCase()} "${(e.getAttribute("aria-label") || e.textContent || e.getAttribute("name") || "").trim().replace(/\s+/g, " ").slice(0, 28)}"`;
  const visivel = (e) => e.checkVisibility({ visibilityProperty: true, opacityProperty: true }) && !e.closest(".sr-only");
  const fixo = (e) => { for (; e; e = e.parentElement) if (/fixed|sticky/.test(getComputedStyle(e).position)) return true; return false; };
  // recorta pelo que as caixas com rolagem ou corte realmente mostram
  const recortar = (e, q) => {
    let { left, right, top, bottom } = q;
    for (let a = e; a && a !== document.body; a = a.parentElement) {
      if (getComputedStyle(a).overflowX === "visible") continue;
      const c = a.getBoundingClientRect();
      left = Math.max(left, c.left); right = Math.min(right, c.right); top = Math.max(top, c.top); bottom = Math.min(bottom, c.bottom);
    }
    return right - left > 1 && bottom - top > 1 ? { left, right, top, bottom } : null;
  };
  const textos = [];
  const andar = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n; (n = andar.nextNode()); ) {
    const e = n.parentElement;
    if (!n.textContent.trim() || /OPTION|SCRIPT|STYLE/.test(e.tagName) || !visivel(e)) continue;
    const range = document.createRange();
    range.selectNodeContents(n);
    for (const q of range.getClientRects()) {
      const v = recortar(e, q);
      if (!v) continue;
      textos.push({ e, ...v, fixo: fixo(e) });
      if (v.right > W + 1) r.push(`fora da tela: ${nome(e)}`);
      const caixa = e.closest(".card, .campo, .btn-1, .btn-2, .chip, .selo");
      if (caixa) {
        const c = caixa.getBoundingClientRect();
        if (v.right > c.right + 1 || v.left < c.left - 1 || v.bottom > c.bottom + 2) r.push(`texto sai da caixa: ${nome(e)}`);
      }
    }
  }
  for (let i = 0; i < textos.length; i++)
    for (let j = i + 1; j < textos.length; j++) {
      const a = textos[i], b = textos[j];
      if (a.e === b.e || a.fixo !== b.fixo || a.e.contains(b.e) || b.e.contains(a.e)) continue;
      const x = Math.min(a.right, b.right) - Math.max(a.left, b.left);
      const y = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
      if (x > 2 && y > 4) r.push(`texto sobre texto: ${nome(a.e)} x ${nome(b.e)}`);
    }
  // controles um por cima do outro
  const ctl = [...document.querySelectorAll("a, button, input, select, textarea, summary")].filter((e) => visivel(e) && e.type !== "hidden" && !fixo(e));
  const caixas = ctl.map((e) => [e, recortar(e, e.getBoundingClientRect())]).filter(([, c]) => c);
  for (let i = 0; i < caixas.length; i++)
    for (let j = i + 1; j < caixas.length; j++) {
      const [a, p] = caixas[i], [b, q] = caixas[j];
      if (a.contains(b) || b.contains(a)) continue;
      // botão posto de propósito sobre a foto do cartão (o texto continua conferido acima)
      if (a.dataset.sobreFoto !== undefined || b.dataset.sobreFoto !== undefined) continue;
      if (Math.min(p.right, q.right) - Math.max(p.left, q.left) > 3 && Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top) > 3) r.push(`controle sobre controle: ${nome(a)} x ${nome(b)}`);
    }
  // texto que não cabe no campo
  const tela = document.createElement("canvas").getContext("2d");
  for (const e of ctl) {
    if (!/INPUT|SELECT/.test(e.tagName) || /checkbox|radio|file|password|datetime/.test(e.type)) continue;
    const s = getComputedStyle(e);
    tela.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`;
    const t = e.tagName === "SELECT" ? e.selectedOptions[0]?.text : !e.value ? e.placeholder : "";
    const livre = e.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight) - (e.tagName === "SELECT" ? 18 : 0);
    // nomes vindos de cadastro podem ser cortados dentro do seletor; rótulos fixos não
    if (t && t.length <= 40 && !/Supercali|etiqueta-comprida/.test(t) && tela.measureText(t).width > livre + 1) r.push(`cortado no campo: "${t}" (${e.name || e.getAttribute("aria-label")})`);
  }
  // a barra de baixo não pode esconder o fim da página
  const barra = document.querySelector('body > nav[aria-label="Principal"]');
  if (barra?.checkVisibility()) {
    scrollTo(0, document.documentElement.scrollHeight);
    const topo = barra.getBoundingClientRect().top;
    const fim = Math.max(...[...document.querySelectorAll("main *, footer *")].filter((e) => visivel(e)).map((e) => e.getBoundingClientRect().bottom));
    if (fim > topo + 1) r.push(`barra inferior cobre o fim da página (${Math.round(fim - topo)}px)`);
    scrollTo(0, 0);
  }
  if (document.documentElement.scrollWidth > W + 1) r.push(`rolagem lateral: ${document.documentElement.scrollWidth}px`);
  return [...new Set(r)].slice(0, 6);
}

async function auditar(p, nomeTela, url) {
  for (const w of LARGURAS) {
    await p.setViewportSize({ width: w, height: 800 });
    const resp = await p.goto(BASE + url, { waitUntil: "networkidle" });
    if (resp.status() >= 500) problemas.set(`${nomeTela}: erro ${resp.status()}`, w);
    await p.evaluate(() => document.querySelectorAll("details").forEach((d) => (d.open = true)));
    for (const a of await p.evaluate(inspecionar)) {
      const k = `${nomeTela}: ${a}`;
      problemas.set(k, [problemas.get(k), w].filter(Boolean).join(","));
    }
    if (w === 320 || w === 1366) await p.screenshot({ path: join(PASTA, `${nomeTela}-${w}.png`), fullPage: true });
    telas++;
  }
}

const ids = JSON.parse(process.env.IDS || "{}");
if (!ids.anuncio) throw new Error("Informe IDS com a saída de tests/estresse.mjs");
const visitante = await contexto();
await visitante.goto(`${BASE}/?q=onix`);
const onix = (await visitante.locator('main a[href^="/anuncio/"]').first().getAttribute("href")).split("/").pop();
for (const [n, u] of [["inicio", "/"], ["pagina2", "/?pagina=2"], ["busca-vazia", "/?q=zzzz"], ["raio", "/?perto=-16.07,-47.98&raio=50"], ["anuncio", `/anuncio/${ids.anuncio}`], ["loja", `/loja/${ids.loja}`],
  ["procuro", "/procuro"], ["financiamento", "/financiamento?valor=99999999"], ["comparar", `/comparar?ids=${ids.anuncio},${onix}`], ["comparar3", `/comparar?ids=${ids.anuncio},${onix},${ids.anuncio.replace(/.$/, "0")}`], ["comparar-vazio", "/comparar"],
  ["entrar", "/entrar"], ["privacidade", "/privacidade"], ["404", "/nada"], ["conta-bloqueada", "/conta-bloqueada"]]) await auditar(visitante, n, u);

const comprador = await contexto("estresse@demo.test");
for (const [n, u] of [["favoritos", "/favoritos"], ["chat-lista-comprador", "/mensagens"], ["chat-comprador", `/mensagens/${ids.conversa}`], ["anuncio-logado", `/anuncio/${ids.anuncio}`], ["cadastro-vendedor", "/painel/cadastro"], ["senha", "/redefinir-senha"]]) await auditar(comprador, n, u);

const dono = await contexto("loja@demo.test");
await dono.goto(`${BASE}/painel/anuncios`);
const meu = await dono.locator(`main a[href^="/painel/anuncios/"]:has-text("GLE")`).first().getAttribute("href");
for (const [n, u] of [["hoje", "/painel"], ["funil", "/painel/crm"], ["cliente-novo", "/painel/crm/novo"], ["ficha", `/painel/crm/${ids.cliente}`], ["meus-anuncios", "/painel/anuncios"],
  ["anuncio-novo", "/painel/anuncios/novo"], ["anuncio-editar", meu], ["whatsapp", "/painel/whatsapp"], ["minha-loja", "/painel/loja"], ["visitas-loja", "/painel/visitas"], ["visitas-comprador", "/visitas"], ["desempenho", "/painel/desempenho"], ["chat-lista-loja", "/mensagens"], ["chat-loja", `/mensagens/${ids.conversa}`]]) await auditar(dono, n, u);

const admin = await contexto("admin@demo.test");
await auditar(admin, "admin", "/admin");

await browser.close();
console.log(`${telas} combinações. Capturas em ${PASTA}`);
console.log(problemas.size ? `PROBLEMAS (${problemas.size}):\n- ${[...problemas].map(([k, w]) => `${k} [${w}]`).join("\n- ")}` : "Nenhum texto sobreposto, cortado ou fora da caixa.");
process.exit(problemas.size ? 1 : 0);
