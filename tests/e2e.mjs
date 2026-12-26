// Fluxo de ponta a ponta em tela de celular. Precisa do site rodando e do seed de demonstração.
// Uso: node tests/e2e.mjs  (BASE=http://localhost:3100, CANAL=msedge|chrome)
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";

const BASE = process.env.BASE || "http://localhost:3100";
if (!/localhost|127\.0\.0\.1/.test(BASE)) throw new Error("Só em ambiente local");
const PASTA = process.env.SAIDA || join(tmpdir(), "san-e2e");
mkdirSync(PASTA, { recursive: true });
const run = Date.now().toString().slice(-6);
const browser = await chromium.launch({ channel: process.env.CANAL || "msedge" });
const falhas = [];
const erros = [];

async function pessoa(largura = 390) {
  const ctx = await browser.newContext({ viewport: { width: largura, height: 844 }, locale: "pt-BR", hasTouch: largura < 700 });
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  p.on("pageerror", (e) => erros.push(`${p.url()} ${e.message}`));
  p.on("console", (m) => m.type() === "error" && erros.push(`${p.url()} ${m.text().slice(0, 200)}`));
  p.on("dialog", (d) => d.accept("Comprou em outro lugar"));
  return p;
}
const foto = async (p, nome, texto) => {
  await p.screenshot({ path: join(PASTA, `${nome}.png`), fullPage: false });
  const sobra = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (sobra > 1) falhas.push(`${nome}: rolagem horizontal de ${sobra}px`);
  if (texto) console.log("  captura", nome, texto);
};
async function passo(nome, fn) {
  try {
    await fn();
    console.log("OK   ", nome);
  } catch (e) {
    falhas.push(`${nome}: ${e.message.split("\n")[0]}`);
    console.log("FALHA", nome, e.message.split("\n").slice(0, 3).join(" | "));
  }
}
const ver = (p, t) => p.getByText(t).first().waitFor();
const botao = (p, n) => p.getByRole("button", { name: n }).first();
async function login(p, email, senha) {
  await p.goto(`${BASE}/entrar`);
  await p.locator("form").first().getByLabel("E-mail").fill(email);
  await p.locator("form").first().getByLabel("Senha").fill(senha);
  await botao(p, "Entrar").click();
  await p.waitForURL(/painel/);
}

const comprador = await pessoa();
await passo("busca, filtros, contador e limpar", async () => {
  await comprador.goto(BASE);
  await ver(comprador, /\d+ ofertas/);
  await foto(comprador, "01-busca");
  await comprador.getByRole("link", { name: "Motos" }).click();
  await ver(comprador, "1 oferta");
  await comprador.getByRole("link", { name: "Todos" }).click();
  await ver(comprador, /[2-9] ofertas/);
  await comprador.getByText("Filtros e ordenação").click();
  await comprador.locator("details").getByLabel("Preço máximo").fill("30000");
  await comprador.locator("details").getByLabel("Ano mínimo").fill("2020");
  await botao(comprador.locator("details"), "Aplicar").click();
  await ver(comprador, "1 oferta");
  await comprador.goto(`${BASE}/?q=onix`);
  await ver(comprador, "1 oferta");
  await comprador.goto(`${BASE}/?q=${encodeURIComponent("),status.eq.rascunho")}`);
  await ver(comprador, /^[0-9]+ ofertas?/);
  await comprador.goto(`${BASE}/?marca=Fiat&cidade=Gama`);
  await ver(comprador, "1 oferta");
  await comprador.getByRole("link", { name: "limpar filtros" }).click();
  await ver(comprador, /[2-9]\d* ofertas/);
});

await passo("anúncio, galeria, WhatsApp com mensagem pronta e lead identificado", async () => {
  await comprador.goto(`${BASE}/?q=onix`);
  await comprador.locator('a[href^="/anuncio/"]').first().click();
  await ver(comprador, "Nunca pague sinal sem ver o veículo.");
  const href = await comprador.getByRole("link", { name: "Chamar no WhatsApp" }).getAttribute("href");
  if (!/wa\.me\/5561900000000\?text=.*c%C3%B3d/.test(href)) throw new Error("link do WhatsApp errado: " + href);
  await foto(comprador, "02-anuncio");
  await comprador.getByText("Quero que o vendedor me retorne").click();
  await comprador.getByLabel("Seu nome").fill(`Carla Teste ${run}`);
  await comprador.getByLabel("Seu WhatsApp").fill(`619${run}11`);
  await comprador.getByRole("checkbox").check();
  await botao(comprador, "Pedir test drive").click();
  await ver(comprador, "Pedido enviado ao vendedor.");
  await comprador.getByText("Denunciar anúncio").click();
  await botao(comprador, "Enviar denúncia").click();
  await ver(comprador, "Denúncia recebida");
});

await passo("perfil da loja lista o estoque ativo", async () => {
  await comprador.locator("a[data-loja]").click();
  await ver(comprador, "4 veículos no estoque");
  await foto(comprador, "03-loja");
});

await passo("rota protegida manda para o login", async () => {
  await comprador.goto(`${BASE}/painel/crm`);
  await comprador.waitForURL(/entrar/);
});

const lojista = await pessoa();
await passo("lojista: cliente, funil, interação, lembrete, etiqueta e busca", async () => {
  await login(lojista, "loja@demo.test", "demo-local-123");
  await ver(lojista, "Quem chamar agora");
  await lojista.goto(`${BASE}/painel/crm`);
  await ver(lojista, `Carla Teste ${run}`);
  await lojista.getByRole("link", { name: "Novo cliente" }).click();
  await lojista.getByLabel("Nome", { exact: true }).fill(`Bruno Teste ${run}`);
  await lojista.getByLabel("WhatsApp com DDD").fill(`618${run}22`);
  await lojista.getByLabel("Veículo de interesse").fill("Polo 2021");
  await lojista.getByLabel("Orçamento (R$)").fill("75000");
  await lojista.getByLabel("Pagamento").selectOption("troca");
  await lojista.getByRole("checkbox").check();
  await botao(lojista, "Salvar cliente").click();
  await ver(lojista, "Linha do tempo");
  await botao(lojista, "Liguei").click();
  await ver(lojista, "Registrado.");
  await lojista.getByLabel("Etapa do funil").selectOption("conversando");
  await botao(lojista, "Mover").click();
  await ver(lojista, "Etapa: Conversando");
  await lojista.getByLabel("O que fazer").fill(`Ligar sobre o Polo ${run}`);
  const ontem = new Date(Date.now() - 27 * 3600_000).toISOString().slice(0, 16);
  await lojista.getByLabel("Quando").fill(ontem);
  await botao(lojista, "Criar lembrete").click();
  await ver(lojista, "Lembrete criado.");
  await ver(lojista, "Atrasada");
  await lojista.getByLabel("Nova etiqueta").fill("quente");
  await botao(lojista, "Adicionar").click();
  await ver(lojista, "quente ✕");
  await foto(lojista, "04-ficha");
  await lojista.goto(`${BASE}/painel/crm?q=quente`);
  await ver(lojista, "1 cliente");
  await lojista.getByLabel(`Mover Bruno Teste ${run}`).selectOption("perdido");
  await lojista.getByRole("heading", { name: /Perdido 1/ }).waitFor();
  await foto(lojista, "05-funil");
  await lojista.goto(`${BASE}/painel`);
  await ver(lojista, `Ligar sobre o Polo ${run}`);
  await foto(lojista, "06-hoje");
  await botao(lojista, "Concluir").click();
  await ver(lojista, "Concluída.");
});

await passo("lojista: publica anúncio pelo celular com 3 fotos", async () => {
  // gera fotos de exemplo no próprio navegador
  const arquivos = [];
  for (let i = 1; i <= 3; i++) {
    const b64 = await lojista.evaluate((n) => {
      const c = document.createElement("canvas");
      c.width = 2400; c.height = 1800;
      const g = c.getContext("2d");
      g.fillStyle = `hsl(${n * 90} 30% 35%)`; g.fillRect(0, 0, 2400, 1800);
      g.fillStyle = "#fff"; g.font = "120px sans-serif"; g.fillText("FOTO DE EXEMPLO " + n, 600, 900);
      return c.toDataURL("image/jpeg", 0.9).split(",")[1];
    }, i);
    const caminho = join(PASTA, `exemplo${i}.jpg`);
    writeFileSync(caminho, Buffer.from(b64, "base64"));
    arquivos.push(caminho);
  }
  const inicio = Date.now();
  await lojista.goto(`${BASE}/painel/anuncios/novo`);
  await lojista.getByLabel("Marca").fill("Toyota");
  await lojista.getByLabel("Modelo").fill("Corolla");
  await lojista.getByLabel("Ano", { exact: true }).fill("2020");
  await botao(lojista, "Continuar").click();
  await lojista.getByLabel("Quilometragem").fill("52000");
  await lojista.getByLabel("Preço (R$)").fill("98.500");
  await botao(lojista, "Continuar").click();
  await lojista.getByLabel("Descrição do veículo").fill("Anúncio fictício criado pelo teste.");
  await botao(lojista, "Salvar e enviar fotos").click();
  await ver(lojista, "Fotos (0)");
  await botao(lojista, "Publicar").click();
  await ver(lojista, "Envie pelo menos 3 fotos");
  await lojista.locator('input[type="file"]').setInputFiles(arquivos);
  await ver(lojista, "Fotos (3)");
  await botao(lojista, "Publicar").click();
  await ver(lojista, "Anúncio publicado.");
  console.log(`  publicação automatizada levou ${((Date.now() - inicio) / 1000).toFixed(1)}s`);
  await foto(lojista, "07-anuncio-publicado");
  await lojista.getByRole("link", { name: "Ver no site" }).click();
  await ver(lojista, "R$ 98.500");
});

await passo("lojista: modelo de mensagem e tela do WhatsApp sem Evolution", async () => {
  await lojista.goto(`${BASE}/painel/whatsapp`);
  await lojista.getByText("Novo modelo").click();
  await lojista.getByLabel("Nome", { exact: true }).last().fill(`Retomada ${run}`);
  await lojista.getByLabel(/^Texto/).last().fill("Oi {nome}, ainda procura o {veiculo}?");
  await lojista.getByRole("checkbox", { name: "Aprovo este texto para envio" }).last().check();
  await botao(lojista, "Criar modelo").click();
  await ver(lojista, "Modelo salvo e aprovado.");
  await foto(lojista, "08-whatsapp");
});

const admin = await pessoa(1280);
await passo("autônomo: cadastro, aprovação no admin e selo", async () => {
  const auto = await pessoa();
  await auto.goto(`${BASE}/entrar`);
  await auto.getByText("Criar conta grátis").click();
  const f = auto.locator("details").first();
  await f.getByLabel("Seu nome").fill("Autônomo Teste");
  await f.getByLabel("E-mail").fill(`auto${run}@demo.test`);
  await f.getByLabel("WhatsApp com DDD").fill("61900000001");
  await f.getByLabel(/^Senha/).fill("demo-local-123");
  await f.getByLabel("Repita a senha").fill("demo-local-123");
  await f.getByRole("checkbox").check();
  await botao(auto, "Criar conta").click();
  await auto.waitForURL(/cadastro/);
  await auto.getByText("Autônomo", { exact: true }).click();
  // CPF gerado só para teste (dígitos verificadores válidos)
  const base = ("700" + run).split("").map(Number);
  for (const n of [10, 11]) {
    const r = base.reduce((s, d, i) => s + d * (n - i), 0) % 11;
    base.push(r < 2 ? 0 : 11 - r);
  }
  await auto.getByLabel(/^CPF/).fill(base.join(""));
  await auto.getByLabel("Nome que aparece nos anúncios").fill(`Autônomo ${run}`);
  await auto.getByLabel("WhatsApp com DDD").fill("61900000001");
  await botao(auto, "Enviar para verificação").click();
  await ver(auto, "Verificação em análise");
  await login(admin, "admin@demo.test", "demo-local-123");
  await admin.goto(`${BASE}/admin`);
  const card = admin.locator("form").filter({ hasText: `Autônomo ${run}` });
  await card.getByRole("button", { name: "Aprovar" }).click();
  await card.waitFor({ state: "detached" });
  await ver(admin, "Decisão registrada.");
  await foto(admin, "09-admin");
  await auto.goto(`${BASE}/painel`);
  await ver(auto, `Hoje na Autônomo ${run}`);
  if (await auto.getByText("Verificação em análise").count()) throw new Error("continua pendente");
});

await passo("admin remove anúncio denunciado e ele some da busca", async () => {
  await admin.goto(`${BASE}/admin`);
  await botao(admin, "Procede: remover anúncio").click();
  await ver(admin, "Denúncias (0)");
  await comprador.goto(`${BASE}/?q=onix`);
  await ver(comprador, "0 ofertas");
  await foto(comprador, "10-vazio");
});

await passo("recuperação de senha pelo e-mail", async () => {
  const p = await pessoa();
  const email = `auto${run}@demo.test`;
  await p.goto(`${BASE}/entrar`);
  await p.getByText("Esqueci a senha").click();
  await p.locator("details").last().getByLabel("E-mail").fill(email);
  await botao(p, "Enviar link").click();
  await ver(p, "Se o e-mail existir");
  const caixa = "http://127.0.0.1:55324/api/v1";
  let link;
  for (let i = 0; !link && i < 10; i++) {
    await p.waitForTimeout(1000);
    const m = (await (await fetch(`${caixa}/search?query=to:${email}`)).json()).messages?.[0];
    if (m) link = (await (await fetch(`${caixa}/message/${m.ID}`)).json()).HTML.match(/href="([^"]*verify[^"]*)"/)?.[1].replace(/&amp;/g, "&");
  }
  if (!link) throw new Error("e-mail não chegou na caixa local");
  await p.goto(link);
  await p.waitForURL(/redefinir-senha/);
  await p.getByLabel("Senha").fill("nova-senha-local-123");
  await botao(p, "Salvar").click();
  await ver(p, "Senha alterada.");
});

await passo("layout no computador", async () => {
  const d = await pessoa(1280);
  await d.goto(BASE);
  await ver(d, /ofertas/);
  await foto(d, "11-busca-desktop");
});

await browser.close();
console.log(`\nCapturas em ${PASTA}`);
console.log(falhas.length ? `FALHAS (${falhas.length}):\n- ${falhas.join("\n- ")}` : "Todos os passos passaram.");
console.log(erros.length ? `Erros no console:\n- ${[...new Set(erros)].slice(0, 10).join("\n- ")}` : "Sem erros no console.");
process.exit(falhas.length ? 1 : 0);
