// Cobre os demais botões e recursos, em tela de celular. Rode logo após `supabase db reset && npm run seed`.
import { mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";

const BASE = process.env.BASE || "http://localhost:3100";
if (!/localhost|127\.0\.0\.1/.test(BASE)) throw new Error("Só em ambiente local");
const PASTA = process.env.SAIDA || join(tmpdir(), "san-botoes");
mkdirSync(PASTA, { recursive: true });
const run = Date.now().toString().slice(-6);
const browser = await chromium.launch({ channel: process.env.CANAL || "msedge" });
const falhas = [];
const erros = [];
const alertas = [];

async function pessoa(largura = 390, extra = {}) {
  const ctx = await browser.newContext({ viewport: { width: largura, height: 844 }, locale: "pt-BR", hasTouch: largura < 700, acceptDownloads: true, ...extra });
  const p = await ctx.newPage();
  p.setDefaultTimeout(15000);
  p.on("pageerror", (e) => erros.push(`${p.url()} ${e.message}`));
  p.on("console", (m) => m.type() === "error" && erros.push(`${p.url()} ${m.text().slice(0, 200)}`));
  p.on("dialog", (d) => {
    alertas.push(d.message());
    d.accept("Comprou em outro lugar");
  });
  return p;
}
async function passo(nome, fn) {
  try {
    await fn();
    console.log("OK   ", nome);
  } catch (e) {
    const onde = (e.stack.match(/botoes\.mjs:\d+/g) || [])[0] ?? "";
    falhas.push(`${nome}: ${e.message.split("\n")[0]} ${onde}`);
    console.log("FALHA", nome, onde, e.message.split("\n").slice(0, 3).join(" | "));
  }
}
const ver = (p, t) => p.getByText(t).first().waitFor();
const botao = (p, n) => p.getByRole("button", { name: n }).first();
const afirmar = (c, m) => {
  if (!c) throw new Error(m);
};
const foto = async (p, nome) => {
  await p.screenshot({ path: join(PASTA, `${nome}.png`), fullPage: true });
  const sobra = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  if (sobra > 1) falhas.push(`${nome}: rolagem horizontal de ${sobra}px`);
};
async function login(p, email, senha = "demo-local-123") {
  await p.goto(`${BASE}/entrar`);
  await p.locator("form").first().getByLabel("E-mail").fill(email);
  await p.locator("form").first().getByLabel("Senha").fill(senha);
  await botao(p, "Entrar").click();
  await p.waitForURL(/painel/);
}
async function arquivo(p, nome, w, h, cor) {
  const b64 = await p.evaluate(([w, h, cor]) => {
    const c = document.createElement("canvas");
    c.width = w; c.height = h;
    const g = c.getContext("2d");
    g.fillStyle = `hsl(${cor} 40% 40%)`; g.fillRect(0, 0, w, h);
    g.fillStyle = "#fff"; g.font = `${w / 14}px sans-serif`; g.fillText("EXEMPLO " + cor, w / 8, h / 2);
    return c.toDataURL("image/jpeg", 0.9).split(",")[1];
  }, [w, h, cor]);
  const caminho = join(PASTA, `${nome}.jpg`);
  writeFileSync(caminho, Buffer.from(b64, "base64"));
  return caminho;
}
const abrirAnuncio = async (p, termo) => {
  await p.goto(`${BASE}/?q=${termo}`);
  await p.locator('main a[href^="/anuncio/"]').first().click();
  await p.waitForURL(/anuncio\//);
};

const visitante = await pessoa();
await passo("para você: pergunta, filtra, ajusta e esquece", async () => {
  await visitante.goto(BASE);
  await ver(visitante, "Que veículo você está procurando?");
  await visitante.getByRole("link", { name: "Moto", exact: true }).click();
  await visitante.waitForURL(/procuro/);
  await botao(visitante, "Ver veículos para mim").click();
  const regiao = visitante.getByRole("region", { name: "Para você" });
  await regiao.getByText("Honda CG 160").waitFor();
  afirmar((await regiao.getByRole("link", { name: /Onix|Polo|Uno/ }).count()) === 0, "carro apareceu para quem quer moto");
  await regiao.getByRole("link", { name: "Ajustar" }).click();
  await visitante.getByRole("link", { name: "Carro", exact: true }).click();
  await visitante.waitForURL(/tipo=carro/);
  await visitante.getByLabel("Até (R$)").fill("80.000");
  await visitante.getByRole("checkbox", { name: "Volkswagen" }).check();
  await foto(visitante, "procuro");
  await botao(visitante, "Ver veículos para mim").click();
  await regiao.getByText("Volkswagen Polo").waitFor();
  const primeiro = await regiao.locator('a[href^="/anuncio/"]').first().innerText();
  afirmar(/Polo/.test(primeiro), "marca preferida não veio primeiro: " + primeiro);
  await foto(visitante, "para-voce");
  await regiao.getByRole("link", { name: "Ajustar" }).click();
  await botao(visitante, "Esquecer minhas preferências").click();
  await ver(visitante, "Que veículo você está procurando?");
});

await passo("comparador: adiciona 3, remove, filtra por preço", async () => {
  await abrirAnuncio(visitante, "polo");
  await botao(visitante, /^Comparar Volkswagen Polo/).click();
  await ver(visitante, "Parecidos com a sua escolha");
  afirmar((await visitante.getByRole("link", { name: "Comparar Fiat Uno 2014" }).count()) === 0, "carro muito mais barato apareceu como parecido");
  await visitante.getByRole("link", { name: "Comparar Chevrolet Onix 2022" }).click();
  await ver(visitante, "Vantagens do Polo 2021");
  await ver(visitante, "Quilometragem");
  await visitante.getByText("Filtrar por preço").click();
  await visitante.getByLabel("Marca ou modelo").fill("uno");
  await botao(visitante, "Filtrar opções").click();
  await visitante.getByRole("link", { name: "Comparar Fiat Uno 2014" }).click();
  await ver(visitante, "Vantagens do Uno 2014");
  afirmar((await visitante.getByText("Adicionar outro").count()) === 0, "deixou passar de 3");
  await foto(visitante, "comparar-3");
  await visitante.getByRole("link", { name: "Remover" }).last().click();
  await ver(visitante, "Adicionar outro");
  const semFiltro = new URL(visitante.url()).searchParams.get("ids");
  await visitante.goto(`${BASE}/comparar?ids=${semFiltro}`);
  await visitante.getByText("Filtrar por preço").click();
  await visitante.getByLabel("Até", { exact: true }).fill("1");
  await botao(visitante, "Filtrar opções").click();
  await ver(visitante, "Nenhum veículo com esses filtros.");
  await visitante.goto(`${BASE}/comparar?ids=lixo,%3Cscript%3E&tipo=moto`);
  await ver(visitante, "Comparar motos");
});

await passo("comparar direto dos cartões soma os veículos", async () => {
  const p = await pessoa();
  await p.goto(BASE);
  await botao(p, /^Comparar Volkswagen Polo/).click();
  await p.waitForURL(/comparar\?ids=/);
  await p.goto(BASE);
  await botao(p, /^Comparar Chevrolet Onix/).click();
  await ver(p, "Vantagens do Polo 2021");
  await ver(p, "Vantagens do Onix 2022");
});

await passo("financiamento e refinanciamento", async () => {
  await abrirAnuncio(visitante, "polo");
  await visitante.getByRole("link", { name: "Calcular parcelas" }).click();
  await ver(visitante, "Juros de veículos hoje");
  await ver(visitante, /ao mês/);
  await ver(visitante, "60x");
  const lista = visitante.getByRole("region", { name: "Simulador" }).locator("li").first();
  const semEntrada = await lista.innerText();
  await visitante.getByLabel(/^Entrada/).fill("20.000");
  afirmar((await lista.innerText()) !== semEntrada, "a entrada não mudou a parcela");
  await visitante.getByLabel("Juros ao mês (%)").fill("99");
  await ver(visitante, "Informe uma taxa entre 0 e 20%");
  await visitante.getByLabel("Juros ao mês (%)").fill("2");
  await botao(visitante, "Refinanciar meu carro").click();
  await visitante.getByLabel("Quanto vale o seu carro (R$)").fill("100.000");
  await visitante.getByLabel("Quanto ainda deve nele (R$)").fill("20.000");
  await ver(visitante, "R$ 50.000");
  await visitante.getByLabel("Quanto ainda deve nele (R$)").fill("80.000");
  await ver(visitante, "O que você ainda deve é maior");
  await foto(visitante, "financiamento");
});

await passo("busca sem acento", async () => {
  await visitante.goto(`${BASE}/?q=aguas claras`);
  await ver(visitante, "1 oferta");
});

await passo("raio em km pela localização", async () => {
  const p = await pessoa(390, { geolocation: { latitude: -15.833, longitude: -48.057 }, permissions: ["geolocation"] });
  await p.goto(BASE);
  await botao(p, "Perto de mim").click();
  await p.waitForURL(/perto=/);
  await ver(p, /km de você/);
  await p.getByRole("group", { name: "Raio de busca" }).getByRole("link", { name: "5 km", exact: true }).click();
  await ver(p, "2 ofertas");
  await p.getByRole("group", { name: "Raio de busca" }).getByRole("link", { name: "300 km" }).click();
  await ver(p, "4 ofertas");
  await foto(p, "raio");
  // o raio combinado com cada filtro e cada ordenação
  const base = "/?perto=-15.83,-48.06&raio=300";
  for (const q of ["ordem=menor", "ordem=maior", "ordem=km", "ordem=ano", "ordem=distancia", "tipo=carro", "marca=Fiat", "cidade=Gama", "vendedor=loja", "de=1000&ate=999999", "anode=2000&anoate=2030&km=500000", "q=onix", "pagina=2"]) {
    const r = await p.goto(`${BASE}${base}&${q}`);
    afirmar(r.status() === 200, q + " respondeu " + r.status());
    await ver(p, /\d+ oferta/);
  }
  await p.goto(BASE + base);
  await botao(p, "Perto de mim").click();
  await p.waitForURL((u) => !u.search.includes("perto"));
});

const comprador = await pessoa();
const email = `comprador${run}@demo.test`;
await passo("cadastro: recusa senha fraca e senhas diferentes, aceita a boa", async () => {
  const tentar = async (senha, repetir) => {
    await comprador.goto(`${BASE}/entrar`);
    await comprador.getByText("Criar conta grátis").click();
    const f = comprador.locator("details").first();
    await f.getByLabel("Seu nome").fill("Paula Compradora");
    await f.getByLabel("E-mail").fill(email);
    await f.getByLabel("WhatsApp com DDD").fill(`617${run}33`);
    await f.getByLabel(/^Senha/).fill(senha);
    await f.getByLabel("Repita a senha").fill(repetir);
    await f.getByRole("checkbox").check();
    await botao(comprador, "Criar conta").click();
  };
  await tentar("somenteletras", "somenteletras");
  await ver(comprador, "com letras e números");
  await tentar("boa-senha-123", "outra-senha-123");
  await ver(comprador, "As senhas não são iguais.");
  await tentar("demo-local-123", "demo-local-123");
  await comprador.waitForURL((u) => !u.pathname.startsWith("/entrar"));
});

let conversa;
await passo("comprador: favoritar, compartilhar, pedir simulação e chamar no chat", async () => {
  await abrirAnuncio(comprador, "polo");
  await botao(comprador, "♡ Favoritar").click();
  await botao(comprador, "♥ Salvo").waitFor();
  await comprador.goto(`${BASE}/favoritos`);
  await ver(comprador, "Volkswagen Polo");
  await abrirAnuncio(comprador, "polo");
  await botao(comprador, "♥ Salvo").click();
  await botao(comprador, "♡ Favoritar").waitFor();
  await comprador.context().grantPermissions(["clipboard-read", "clipboard-write"]);
  await comprador.evaluate(() => (navigator.share = undefined));
  await botao(comprador, "Compartilhar").click();
  await ver(comprador, "Link copiado");
  await comprador.getByText("Quero que o vendedor me retorne").click();
  await comprador.getByLabel("Seu nome").fill("Paula Compradora");
  await comprador.getByLabel("Seu WhatsApp", { exact: true }).fill(`617${run}33`);
  await comprador.getByText("Aceito que o vendedor").first().click();
  await botao(comprador, "Simular financiamento").click();
  await ver(comprador, "Pedido enviado ao vendedor.");
  await comprador.getByText("Conversar pelo chat").click();
  await comprador.getByLabel("Mensagem").fill(`<img src=x onerror=alert(1)> disponível? ${run}`);
  await comprador.getByLabel("Pagamento").selectOption("financiado");
  await comprador.getByLabel("Orçamento (R$)").fill("80.000");
  await botao(comprador, "Enviar mensagem").click();
  await comprador.waitForURL(/mensagens\/[0-9a-f-]{36}/);
  conversa = new URL(comprador.url()).pathname;
  await ver(comprador, `disponível? ${run}`);
  afirmar((await comprador.locator('main img[src="x"]').count()) === 0, "HTML do usuário foi interpretado");
  await foto(comprador, "chat-comprador");
});

const lojista = await pessoa();
await passo("chat: lojista responde, comprador recebe sem recarregar, ficha aponta próximo passo", async () => {
  await login(lojista, "loja@demo.test");
  await ver(lojista, "Quem chamar agora");
  await ver(lojista, "Responder no chat");
  await foto(lojista, "cerebro");
  await lojista.getByRole("navigation", { name: "Painel do vendedor" }).getByRole("link", { name: /Chat/ }).click();
  await ver(lojista, "Nova");
  await lojista.locator('main a[href^="/mensagens/"]').filter({ hasText: "Paula" }).click();
  await lojista.getByLabel("Mensagem").fill(`Disponível sim, Paula ${run}`);
  await botao(lojista, "Enviar").click();
  await ver(lojista, `Disponível sim, Paula ${run}`);
  await ver(comprador, `Disponível sim, Paula ${run}`);
  await lojista.getByRole("link", { name: "Ver ficha do cliente" }).click();
  await ver(lojista, "Próximo passo");
  await ver(lojista, "Do seu estoque que podem servir");
  afirmar((await lojista.getByText("Há mensagem esperando resposta").count()) === 0, "continua pedindo resposta depois de responder");
  await foto(lojista, "ficha-cerebro");
  const [download] = await Promise.all([
    lojista.waitForEvent("download"),
    lojista.getByText("Pedido do titular (LGPD)").click().then(() => lojista.getByRole("link", { name: "Exportar dados" }).click()),
  ]);
  const fs = await import("node:fs/promises");
  afirmar((await fs.readFile(await download.path(), "utf8")).includes("Paula"), "exportação sem os dados do cliente");
});

await passo("cliente: consentimento, fila de mensagem, cancelar, parar, etiqueta, adiar e apagar", async () => {
  await lojista.goto(`${BASE}/painel/whatsapp`);
  await lojista.getByText("Novo modelo").click();
  await lojista.getByLabel("Nome", { exact: true }).last().fill(`Retorno ${run}`);
  await lojista.getByLabel(/^Texto/).last().fill("Oi {nome}, sobre o {veiculo}");
  await lojista.getByRole("checkbox", { name: "Aprovo este texto para envio" }).last().check();
  await botao(lojista, "Criar modelo").click();
  await ver(lojista, "Modelo salvo e aprovado.");
  const regra = lojista.locator("form").filter({ hasText: "Sem resposta na etapa Conversando" });
  await regra.getByLabel("Modelo aprovado").selectOption({ label: `Retorno ${run}` });
  await regra.getByLabel("Dias sem resposta").fill("3");
  await regra.getByRole("button", { name: "Salvar regra" }).click();
  await regra.getByText("ligada", { exact: true }).waitFor();
  await regra.getByLabel("Modelo aprovado").selectOption("");
  await regra.getByRole("button", { name: "Salvar regra" }).click();
  await regra.getByText("ligada", { exact: true }).waitFor({ state: "detached" });

  await botao(lojista, "Conectar por QR Code").click();
  await lojista.getByAltText("QR Code para conectar o WhatsApp").waitFor({ timeout: 40000 });
  await lojista.reload();
  await lojista.getByLabel("Máximo por hora").fill("5");
  await lojista.locator("form").filter({ has: lojista.getByLabel("Máximo por hora") }).getByRole("button", { name: "Salvar" }).click();
  await lojista.waitForTimeout(1500);
  await lojista.reload();
  afirmar((await lojista.getByLabel("Máximo por hora").inputValue()) === "5", "limite não foi salvo");

  await lojista.goto(`${BASE}/painel/crm/novo`);
  await lojista.getByLabel("Nome", { exact: true }).fill(`Diego Teste ${run}`);
  await lojista.getByLabel("WhatsApp com DDD").fill(`616${run}44`);
  await botao(lojista, "Salvar cliente").click();
  await ver(lojista, "Sem consentimento registrado");
  await botao(lojista, "O cliente autorizou contato pelo WhatsApp").click();
  await ver(lojista, "Consentimento registrado.");
  await lojista.getByLabel("Modelo aprovado").selectOption({ label: `Retorno ${run}` });
  await lojista.getByRole("checkbox", { name: "Revisei e aprovo este envio" }).check();
  await botao(lojista, "Colocar na fila").click();
  await ver(lojista, /Na fila\. Sai no horário/);
  await botao(lojista, "Cancelar").click();
  await ver(lojista, /cancelado ·/);
  await lojista.getByLabel("Nova etiqueta").fill("temp");
  await botao(lojista, "Adicionar").click();
  await botao(lojista, "Remover etiqueta").click();
  await botao(lojista, "Remover etiqueta").waitFor({ state: "detached" });
  await lojista.getByLabel("O que fazer").fill(`Adiar ${run}`);
  await botao(lojista, "Criar lembrete").click();
  await ver(lojista, "Lembrete criado.");
  await botao(lojista, "Adiar 1 dia").click();
  await ver(lojista, /Adiad/);
  await lojista.getByText("Editar dados").click();
  await lojista.getByLabel("Veículo de interesse").fill("Onix 2022");
  await botao(lojista, /Salvar/).waitFor();
  await lojista.locator("details").filter({ hasText: "Editar dados" }).getByRole("button", { name: /Salvar/ }).click();
  await ver(lojista, "Cliente atualizado.");
  await botao(lojista, "Cliente pediu para parar").click();
  await ver(lojista, "O envio está bloqueado.");
  await lojista.getByText("Pedido do titular (LGPD)").click();
  await lojista.getByLabel(/digite APAGAR/).fill("apaga");
  await botao(lojista, "Apagar cliente").click();
  await ver(lojista, "Digite APAGAR para confirmar.");
  await lojista.reload(); // volta com o quadro fechado, como o usuário veria
  await lojista.getByText("Pedido do titular (LGPD)").click();
  await lojista.getByLabel(/digite APAGAR/).fill("APAGAR");
  await botao(lojista, "Apagar cliente").click();
  await lojista.waitForURL(/painel\/crm$/);
  await lojista.getByText(`Diego Teste ${run}`).waitFor({ state: "detached" });
});

let slug = `loja-teste-${run}`;
await passo("loja digital: endereço, logo, capa, perfil, saudação e filtros", async () => {
  await lojista.goto(`${BASE}/painel/loja`);
  await lojista.getByLabel("Endereço da loja no site").fill(slug);
  await botao(lojista, "Mudar endereço").click();
  await ver(lojista, "Endereço da sua loja atualizado.");
  for (const [qual, cor] of [["logo", 10], ["capa", 200]]) {
    const f = lojista.locator("form").filter({ has: lojista.getByRole("button", { name: `Salvar ${qual}` }) });
    await f.getByLabel("Arquivo de imagem").setInputFiles(await arquivo(lojista, qual, 1600, 900, cor));
    await f.getByRole("button", { name: `Salvar ${qual}` }).click();
    await f.locator("img").waitFor();
  }
  await lojista.getByLabel("Sobre").fill(`Loja fictícia de teste ${run}`);
  await botao(lojista, "Salvar perfil").click();
  await ver(lojista, "Perfil salvo.");
  await lojista.getByLabel(/Resposta automática/).fill("Oi! Já vamos te responder.");
  await botao(lojista, "Salvar saudação").click();
  await ver(lojista, "Saudação salva.");
  await lojista.getByRole("link", { name: "Ver minha loja" }).click();
  await ver(lojista, `Loja fictícia de teste ${run}`);
  await lojista.getByAltText(/^Logo de/).waitFor();
  await lojista.getByAltText(/^Capa de/).waitFor();
  await foto(lojista, "loja-digital");
  await lojista.getByLabel("Buscar nesta loja").fill("polo");
  await botao(lojista, "Filtrar").click();
  await ver(lojista, "1 veículo no estoque");
  await lojista.getByLabel("Buscar nesta loja").fill("zzz");
  await botao(lojista, "Filtrar").click();
  await lojista.getByRole("link", { name: "Ver todo o estoque" }).click();
  await ver(lojista, "4 veículos no estoque");
});

await passo("comprador avalia a loja depois de ter entrado em contato", async () => {
  await comprador.goto(`${BASE}/loja/${slug}`);
  await comprador.getByText("Avaliar (para quem").click();
  await comprador.getByLabel("Comentário").fill(`Atendimento de teste ${run}`);
  await botao(comprador, "Enviar avaliação").click();
  await ver(comprador, "Avaliação enviada.");
  await ver(comprador, `Atendimento de teste ${run}`);
});

await passo("fotos: pequena, repetida, capa, ordem e apagar", async () => {
  await lojista.goto(`${BASE}/painel/anuncios`);
  await lojista.getByRole("link", { name: /Polo/ }).click();
  await ver(lojista, "Fotos (3)");
  const entrada = lojista.locator('input[type="file"]').first();
  await entrada.setInputFiles(await arquivo(lojista, "pequena", 300, 200, 40));
  await ver(lojista, "Foto pequena demais");
  const nova = await arquivo(lojista, "nova", 1200, 1600, 80);
  await entrada.setInputFiles(nova);
  await ver(lojista, "Fotos (4)");
  await entrada.setInputFiles(nova);
  await ver(lojista, "Essa foto já foi enviada");
  const imagens = () => lojista.locator("main section img").evaluateAll((l) => l.map((i) => i.getAttribute("src")));
  const antes = await imagens();
  await botao(lojista, "Mover para antes").waitFor();
  await lojista.getByRole("button", { name: "Mover para antes" }).nth(3).click();
  await lojista.waitForFunction((a) => [...document.querySelectorAll("main section img")][2]?.getAttribute("src") === a, antes[3]);
  await lojista.getByRole("button", { name: "Capa", exact: true }).last().click();
  await lojista.waitForTimeout(1000);
  await lojista.getByRole("button", { name: "Apagar foto" }).last().click();
  await ver(lojista, "Fotos (3)");
});

await passo("loja no endereço curto e painel de desempenho", async () => {
  const antes = lojista.url();
  const p = await pessoa();
  await abrirAnuncio(p, "polo");
  await p.getByRole("button", { name: "Ver foto 2" }).click();
  const loja = await p.locator("a[data-loja]").getAttribute("href");
  afirmar(/^\/[a-z0-9-]+$/.test(loja), `endereço da loja inesperado: ${loja}`);
  await p.waitForTimeout(1500);
  await p.goto(`${BASE}/loja${loja}`);
  afirmar(new URL(p.url()).pathname === loja, "o endereço antigo não redirecionou");
  await ver(p, "no estoque");
  await lojista.goto(`${BASE}/painel/desempenho?dias=7`);
  await ver(lojista, "Visitas por dia");
  await ver(lojista, "Cada anúncio");
  const polo = lojista.getByRole("article", { name: /Polo/ });
  afirmar(!/Visitas\s*0\b/.test(await polo.innerText()), "a visita não foi contada");
  await foto(lojista, "desempenho");
  await lojista.goto(antes);
});

await passo("atendimento automático liga com um clique", async () => {
  const antes = lojista.url();
  await lojista.goto(`${BASE}/painel/whatsapp`);
  await botao(lojista, "Aprovar textos e ligar").click();
  await ver(lojista, "Atendimento automático ligado.");
  await lojista.goto(antes);
});

await passo("descrição do veículo: salva e aparece no anúncio", async () => {
  await lojista.getByLabel("Descrição do veículo").fill(`Único dono, revisado ${run}`);
  await botao(lojista, "Salvar descrição").click();
  await ver(lojista, "Descrição salva.");
  const p = await pessoa();
  await abrirAnuncio(p, "polo");
  await p.getByRole("heading", { name: "Descrição do veículo" }).waitFor();
  await ver(p, `Único dono, revisado ${run}`);
});

await passo("ficha técnica e FIPE", async () => {
  await lojista.getByLabel("Potência (cv)").fill("116");
  await lojista.getByRole("checkbox", { name: "Câmera de ré" }).check();
  await botao(lojista, "Salvar ficha").click();
  await ver(lojista, "Ficha do veículo salva.");
  afirmar((await lojista.getByLabel("Potência (cv)").inputValue()) === "116", "potência não persistiu");
  await botao(lojista, "Buscar na tabela FIPE").click();
  const marca = lojista.getByLabel("Marca na FIPE");
  await marca.selectOption({ label: "VW - VolksWagen" });
  const modelo = lojista.getByLabel("Modelo e versão");
  await modelo.waitFor();
  const opcoes = await modelo.locator("option").evaluateAll((l) => l.filter((o) => /^Polo .*(MSI|1\.0|1\.6)/i.test(o.textContent)).map((o) => o.value));
  let achou = false;
  for (const v of opcoes.reverse().slice(0, 10)) {
    await modelo.selectOption(v);
    const ano = lojista.getByLabel("Ano e combustível");
    await ano.waitFor();
    await lojista.waitForTimeout(500);
    const valor = await ano.locator("option").evaluateAll((l) => l.map((o) => o.value).find((x) => x));
    if (valor) {
      await ano.selectOption(valor);
      achou = true;
      break;
    }
  }
  afirmar(achou, "nenhuma versão com o ano do anúncio");
  await ver(lojista, /de 20\d\d/);
  await foto(lojista, "fipe");
});

await passo("anúncio: pausar, reativar, vendido, republicar e editar", async () => {
  await botao(lojista, "Pausar").click();
  await ver(lojista, "Anúncio pausado.");
  await botao(lojista, "Reativar").click();
  await ver(lojista, "Anúncio publicado.");
  await botao(lojista, "Marcar como vendido").click();
  await ver(lojista, "Marcado como vendido.");
  await botao(lojista, "Republicar").click();
  await ver(lojista, "Anúncio publicado.");
  await lojista.getByText("Editar dados").click();
  await lojista.getByLabel("Preço (R$)").fill("71.900");
  await lojista.locator("details").getByRole("button", { name: "Salvar", exact: true }).click();
  await ver(lojista, "Anúncio salvo.");
  afirmar((await lojista.getByLabel("Descrição do veículo").inputValue()).includes(run), "editar os dados apagou a descrição");
  await ver(lojista, "Fotos (3)");
});

const admin = await pessoa(1280);
await passo("admin: referência de preço e banimento de vendedor", async () => {
  const outro = await pessoa();
  await outro.goto(`${BASE}/entrar`);
  await outro.getByText("Criar conta grátis").click();
  const f = outro.locator("details").first();
  await f.getByLabel("Seu nome").fill("Vendedor Recusado");
  await f.getByLabel("E-mail").fill(`rec${run}@demo.test`);
  await f.getByLabel("WhatsApp com DDD").fill("61900000009");
  await f.getByLabel(/^Senha/).fill("demo-local-123");
  await f.getByLabel("Repita a senha").fill("demo-local-123");
  await f.getByRole("checkbox").check();
  await botao(outro, "Criar conta").click();
  await outro.waitForURL(/cadastro/);
  await outro.getByText("Autônomo", { exact: true }).click();
  const base = ("800" + run).split("").map(Number);
  for (const n of [10, 11]) {
    const r = base.reduce((s, d, i) => s + d * (n - i), 0) % 11;
    base.push(r < 2 ? 0 : 11 - r);
  }
  await outro.getByLabel(/^CPF/).fill(base.join(""));
  await outro.getByLabel("Nome que aparece nos anúncios").fill(`Recusar ${run}`);
  await outro.getByLabel("WhatsApp com DDD").fill("61900000009");
  await botao(outro, "Enviar para verificação").click();
  await ver(outro, "Verificação em análise");

  await login(admin, "admin@demo.test");
  await admin.goto(`${BASE}/admin`);
  await admin.getByText("Cadastrar referência de preço").click();
  for (const [n, v] of [["marca", "Fiat"], ["modelo", "Uno"], ["ano", "2014"], ["valor", "30000"], ["fonte", "teste"]]) await admin.locator(`input[name="${n}"]`).fill(v);
  await admin.locator("form").filter({ has: admin.locator('input[name="fonte"]') }).getByRole("button", { name: "Salvar" }).click();
  await admin.waitForTimeout(1500);
  const card = admin.locator("form").filter({ hasText: `Recusar ${run}` });
  await card.getByLabel("Motivo").fill("documento de teste");
  await card.getByRole("button", { name: "Recusar" }).click();
  await card.waitFor({ state: "detached" });
  await outro.goto(`${BASE}/painel`);
  await ver(outro, /recusad|não aprovad/i);
});

await passo("sair encerra a sessão", async () => {
  await lojista.goto(`${BASE}/painel`);
  await lojista.locator("summary", { hasText: "Mais" }).click();
  await botao(lojista, "Sair").click();
  await lojista.waitForTimeout(1500);
  await lojista.goto(`${BASE}/painel`);
  await lojista.waitForURL(/entrar/);
});

// Abre todos os links internos de cada perfil e procura erro e imagem quebrada.
async function varrer(nome, p) {
  const fila = ["/", "/painel", "/painel/desempenho", "/comparar", "/financiamento", "/procuro", "/favoritos", "/mensagens", "/privacidade", ...(nome === "admin" ? ["/admin"] : [])];
  const vistos = new Set();
  const ruins = [];
  while (fila.length && vistos.size < 120) {
    const u = fila.shift();
    const chave = u.replace(/[0-9a-f-]{36}/g, "ID").replace(/\?.*/, (q) => [...new URLSearchParams(q).keys()].sort().join());
    if (vistos.has(u) || [...vistos].filter((v) => v.replace(/[0-9a-f-]{36}/g, "ID").replace(/\?.*/, (q) => [...new URLSearchParams(q).keys()].sort().join()) === chave).length >= 3) continue;
    vistos.add(u);
    const r = await p.goto(BASE + u, { waitUntil: "networkidle" });
    if (!r || r.status() >= 400) ruins.push(`${u} → ${r?.status()}`);
    const d = await p.evaluate(async () => {
      for (const i of document.images) i.loading = "eager";
      await Promise.all([...document.images].map((i) => i.decode().catch(() => {})));
      return {
        quebradas: [...document.images].filter((i) => !i.naturalWidth).map((i) => i.src),
        erro: /Application error|Unhandled Runtime|Internal Server Error/.test(document.body.innerText),
        links: [...document.querySelectorAll('a[href^="/"]')].map((a) => a.getAttribute("href")).filter((h) => !h.startsWith("/api")),
      };
    });
    if (d.erro) ruins.push(`${u} mostra erro`);
    if (d.quebradas.length) ruins.push(`${u} imagem quebrada ${d.quebradas[0]}`);
    fila.push(...d.links);
  }
  console.log(`  ${nome}: ${vistos.size} endereços abertos`);
  afirmar(!ruins.length, ruins.slice(0, 5).join("; "));
}
await passo("todos os links: visitante", async () => varrer("visitante", await pessoa()));
await passo("todos os links: comprador", async () => varrer("comprador", comprador));
await passo("todos os links: lojista", async () => {
  const p = await pessoa();
  await login(p, "loja@demo.test");
  await varrer("lojista", p);
});
await passo("todos os links: admin", async () => varrer("admin", admin));

await browser.close();
console.log(`\nCapturas em ${PASTA}`);
if (alertas.some((a) => a === "1")) falhas.push("um script digitado pelo usuário foi executado");
console.log(falhas.length ? `FALHAS (${falhas.length}):\n- ${falhas.join("\n- ")}` : "Todos os passos passaram.");
console.log(erros.length ? `Erros no console:\n- ${[...new Set(erros)].slice(0, 10).join("\n- ")}` : "Sem erros no console.");
process.exit(falhas.length ? 1 : 0);
