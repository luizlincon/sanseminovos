// Máscaras, catálogo, detalhes/opcionais e confirmação de e-mail. Só local, após `supabase db reset && npm run seed`.
// A parte do e-mail roda quando o Supabase local está com enable_confirmations = true.
import { mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";

const BASE = process.env.BASE || "http://localhost:3100";
const CORREIO = process.env.CORREIO || "http://127.0.0.1:55324";
if (!/localhost|127\.0\.0\.1/.test(BASE)) throw new Error("Só em ambiente local");
const PASTA = process.env.SAIDA || join(tmpdir(), "san-novidades");
mkdirSync(PASTA, { recursive: true });
const run = Date.now().toString().slice(-6);
const browser = await chromium.launch({ channel: process.env.CANAL || "msedge" });
const falhas = [], erros = [];

async function pessoa(largura = 390) {
  const ctx = await browser.newContext({ viewport: { width: largura, height: 844 }, locale: "pt-BR" });
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  p.on("pageerror", (e) => erros.push(`${p.url()} ${e.message}`));
  p.on("console", (m) => m.type() === "error" && erros.push(`${p.url()} ${m.text().slice(0, 200)}`));
  return p;
}
async function passo(nome, fn) {
  try {
    await fn();
    console.log("OK   ", nome);
  } catch (e) {
    falhas.push(`${nome}: ${e.message.split("\n")[0]}`);
    console.log("FALHA", nome, e.message.split("\n").slice(0, 4).join(" | "));
  }
}
const ver = (p, t) => p.getByText(t).first().waitFor();
const botao = (p, n) => p.getByRole("button", { name: n }).first();
const igual = (a, b, m) => { if (a !== b) throw new Error(`${m}: esperado "${b}", veio "${a}"`); };
const semSobra = async (p, nome) => {
  await p.screenshot({ path: join(PASTA, `${nome}.png`), fullPage: true });
  const s = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (s > 1) throw new Error(`rolagem horizontal de ${s}px em ${nome}`);
};
async function entrar(p, email, senha) {
  await p.goto(`${BASE}/entrar`);
  await p.locator("form").first().getByLabel("E-mail").fill(email);
  await p.locator("form").first().getByLabel("Senha").fill(senha);
  await botao(p, "Entrar").click();
}

await passo("anúncio novo: máscaras, catálogo e opcionais até o público", async () => {
  const p = await pessoa(320);
  await entrar(p, "loja@demo.test", "demo-local-123");
  await p.waitForURL(/painel/);
  await p.goto(`${BASE}/painel/anuncios/novo`);
  await p.getByLabel("Marca").fill("Honda");
  if (!(await p.locator('#modelos option[value="Civic"]').count())) throw new Error("catálogo sem Civic");
  await p.getByLabel("Modelo").fill("Civic");
  if (!(await p.locator("#versoes option").count())) throw new Error("Civic sem versões");
  await p.getByLabel(/^Versão/).fill("1.8 LXL");
  await p.getByRole("textbox", { name: "Ano", exact: true }).pressSequentially("2010x9");
  igual(await p.getByRole("textbox", { name: "Ano", exact: true }).inputValue(), "2010", "máscara de ano");
  await botao(p, "Continuar").click();
  await p.getByLabel("Quilometragem").pressSequentially("261000");
  igual(await p.getByLabel("Quilometragem").inputValue(), "261.000", "máscara de km");
  await p.getByLabel("Preço (R$)").pressSequentially("45900");
  igual((await p.getByLabel("Preço (R$)").inputValue()).replace(/\s/g, " "), "R$ 45.900", "máscara de preço");
  await botao(p, "Continuar").click();
  await p.getByText("Detalhes e opcionais").click();
  await p.getByLabel("Cor").selectOption("Preto");
  await p.locator("select[name=direcao]").selectOption("Elétrica");
  await p.getByLabel("Final da placa").selectOption("5");
  await p.getByRole("checkbox", { name: "Airbags" }).check();
  await p.getByRole("checkbox", { name: "Único dono" }).check();
  await semSobra(p, "novo-320");
  await botao(p, "Salvar e enviar fotos").click();
  await ver(p, "Rascunho salvo");
  igual(await p.getByLabel("Cor").inputValue(), "Preto", "cor não persistiu");
  const imagens = await p.evaluate((r) => [1, 2, 3].map((i) => { const c = document.createElement("canvas"); c.width = 1200; c.height = 900; const g = c.getContext("2d"); g.fillStyle = `hsl(${i * 90} 40% 40%)`; g.fillRect(0, 0, 1200, 900); g.fillStyle = "#fff"; g.font = "90px sans-serif"; g.fillText(`EXEMPLO ${r} ${i}`, i * 100, i * 200); return c.toDataURL("image/jpeg").split(",")[1]; }), run);
  const arquivos = imagens.map((b, i) => ({ name: `f${i}.jpg`, mimeType: "image/jpeg", buffer: Buffer.from(b, "base64") }));
  await p.locator('input[type="file"]').first().setInputFiles(arquivos);
  await p.waitForFunction(() => document.querySelectorAll('img[src*="/fotos/"]').length >= 3, null, { timeout: 40000 });
  await botao(p, "Publicar").click();
  await ver(p, "Anúncio publicado.");
  const id = p.url().split("/").pop();
  const v = await pessoa(320);
  await v.goto(`${BASE}/anuncio/${id}`);
  for (const t of ["Preto", "Elétrica", "261.000 km", "Airbags", "Único dono", /R\$\s45\.900/]) await ver(v, t);
  await semSobra(v, "anuncio-320");
});

await passo("telefone, documento e valores com máscara", async () => {
  const p = await pessoa();
  await p.goto(`${BASE}/entrar`);
  await p.getByText("Criar conta grátis").click();
  const fone = p.getByLabel("WhatsApp com DDD");
  await fone.pressSequentially("61999998888");
  igual(await fone.inputValue(), "(61) 99999-8888", "telefone");
  await p.goto(`${BASE}/?de=20000&ate=80000`);
  await p.getByText("Filtros e ordenação").click();
  igual((await p.locator("input[name=ate]").inputValue()).replace(/\s/g, " "), "R$ 80.000", "filtro de preço");
  await p.goto(`${BASE}/financiamento?valor=68900`);
  igual((await p.getByLabel("Preço do veículo (R$)").inputValue()).replace(/\s/g, " "), "R$ 68.900", "simulador");
});

const comConfirmacao = process.env.CONFIRMACAO === "1";
if (comConfirmacao) await passo("cadastro pede confirmação de e-mail, do começo ao fim", async () => {
  const email = `novo${run}@demo.test`, senha = "teste-local-123";
  const p = await pessoa();
  await p.goto(`${BASE}/entrar`);
  await p.getByText("Criar conta grátis").click();
  const f = p.locator("form").nth(1);
  await f.getByLabel("Seu nome").fill("Pessoa Nova");
  await f.getByLabel("E-mail").fill(email);
  await f.getByLabel("WhatsApp com DDD").fill(`619${run}22`);
  await f.getByLabel(/^Senha/).fill(senha);
  await f.getByLabel("Repita a senha").fill(senha);
  await f.getByRole("checkbox").check();
  await botao(f, "Criar conta").click();
  await p.waitForURL(/confirmar-email/);
  await ver(p, email);
  await semSobra(p, "confirmar");
  await entrar(p, email, senha);
  await p.waitForURL(/confirmar-email/);
  await ver(p, "ainda não confirmou");
  await p.waitForTimeout(1500);
  await botao(p, "Reenviar o e-mail").click();
  await ver(p, "E-mail reenviado.");
  const lista = await (await fetch(`${CORREIO}/api/v1/search?query=${encodeURIComponent(`to:${email}`)}`)).json();
  const msg = await (await fetch(`${CORREIO}/api/v1/message/${lista.messages[0].ID}`)).json();
  const link = msg.HTML.match(/href="([^"]*verify[^"]*)"/)[1].replaceAll("&amp;", "&");
  await p.goto(link);
  await ver(p, "E-mail confirmado");
  await p.context().clearCookies();
  await p.goto(link);
  await ver(p, /venceu|E-mail confirmado/);
  await entrar(p, email, senha);
  await p.waitForURL(/painel/);
});

await browser.close();
console.log(falhas.length ? `\n${falhas.length} FALHA(S)\n${falhas.join("\n")}` : "\nNovidades conferidas.");
console.log(erros.length ? `Erros de console:\n${erros.join("\n")}` : "Sem erros de console.");
process.exit(falhas.length || erros.length ? 1 : 0);
