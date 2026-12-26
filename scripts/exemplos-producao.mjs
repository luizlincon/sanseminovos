// Anúncios FICTÍCIOS de demonstração no servidor, a pedido do dono. Rodar dentro do contêiner do site:
//   docker exec -i -w /app san-evolution-app-1 node --input-type=module < scripts/exemplos-producao.mjs
// As fotos usam texto: antes, instale a fonte no contêiner (apt-get install fonts-dejavu-core fontconfig).
// Para remover tudo: acrescentar -e APAGAR=1 ao docker exec.
// Imprime em stdout as contas criadas (guardar fora do Git); o andamento vai para stderr.
import { randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";

const { NEXT_PUBLIC_SUPABASE_URL: url, NEXT_PUBLIC_SUPABASE_ANON_KEY: publica, SUPABASE_SERVICE_ROLE_KEY: secreta } = process.env;
const opt = { auth: { persistSession: false, autoRefreshToken: false } };
const srv = createClient(url, secreta, opt);
const ok = (r) => { if (r.error) throw new Error(r.error.message); return r.data; };
const EMAILS = { loja: "loja.exemplo@sanseminovos.tech", autonomo: "autonomo.exemplo@sanseminovos.tech", comprador: "comprador.exemplo@sanseminovos.tech" };
const usuarios = ok(await srv.auth.admin.listUsers({ perPage: 1000 })).users;
const achar = (e) => usuarios.find((u) => u.email === e);

if (process.env.APAGAR === "1") {
  for (const email of Object.values(EMAILS)) {
    const u = achar(email);
    if (!u) continue;
    for (const v of ok(await srv.from("vendedores").select("id").eq("user_id", u.id))) {
      for (const a of ok(await srv.from("anuncios").select("id").eq("vendedor_id", v.id))) {
        const l = ok(await srv.storage.from("fotos").list(a.id));
        if (l.length) ok(await srv.storage.from("fotos").remove(l.map((f) => `${a.id}/${f.name}`)));
      }
      ok(await srv.from("vendedores").delete().eq("id", v.id));
    }
    ok(await srv.auth.admin.deleteUser(u.id));
    console.error("removido", email);
  }
  process.exit(0);
}

if (Object.values(EMAILS).some(achar)) throw new Error("Os exemplos já existem. Rode com APAGAR=1 antes de recriar.");

async function conta(email, nome) {
  const senha = `${randomBytes(9).toString("base64url")}a1`;
  ok(await srv.auth.admin.createUser({ email, password: senha, email_confirm: true, user_metadata: { nome } }));
  const c = createClient(url, publica, opt);
  ok(await c.auth.signInWithPassword({ email, password: senha }));
  console.log(`${nome}: ${email}  senha: ${senha}`);
  return c;
}
async function vendedor(c, tipo, nome, documento, cidade) {
  const id = ok(await c.rpc("criar_vendedor", { p_tipo: tipo, p_nome: nome, p_cidade: cidade, p_whatsapp: "61900000000", p_documento: documento, p_endereco: "Endereço fictício de exemplo, 100", p_responsavel: "Responsável Exemplo", p_horario: "Seg a sáb, 8h às 18h" }));
  ok(await srv.from("vendedores").update({ status: "aprovado", verificado_em: new Date().toISOString() }).eq("id", id));
  return id;
}
const foto = (cor, titulo, n) => sharp({ create: { width: 1200, height: 900, channels: 3, background: cor } })
  .composite([{ input: Buffer.from(`<svg width="1200" height="900" font-family="sans-serif" fill="white" text-anchor="middle"><text x="600" y="420" font-size="72">${titulo}</text><text x="600" y="520" font-size="48">FOTO DE EXEMPLO ${n}</text></svg>`) }]).webp().toBuffer();

async function anunciar(c, vid, [tipo, marca, modelo, versao, ano, km, preco, cidade, cambio, cor, ficha]) {
  const a = ok(await c.from("anuncios").insert({ vendedor_id: vid, tipo, marca, modelo, versao: `${versao} (exemplo)`, ano, km, preco, cidade, cambio, combustivel: "flex", ficha,
    descricao: "ANÚNCIO FICTÍCIO DE DEMONSTRAÇÃO. Este veículo não está à venda." }).select("id").single());
  for (let i = 0; i < 3; i++) {
    const path = `${a.id}/${i}.webp`;
    const img = await foto(cor, `${marca} ${modelo}`, i + 1);
    const tipoImg = { contentType: "image/webp", cacheControl: "31536000" };
    ok(await srv.storage.from("fotos").upload(path, img, tipoImg));
    ok(await srv.storage.from("fotos").upload(path.replace(".webp", "_m.webp"), await sharp(img).resize(640, 480).webp({ quality: 72 }).toBuffer(), tipoImg));
    ok(await srv.from("fotos_anuncio").insert({ anuncio_id: a.id, path, ordem: i, capa: i === 0 }));
  }
  ok(await c.from("anuncios").update({ status: "ativo" }).eq("id", a.id));
  console.error("publicado", marca, modelo, preco);
  return a.id;
}

const loja = await conta(EMAILS.loja, "Loja Exemplo");
const autonomo = await conta(EMAILS.autonomo, "Autônomo Exemplo");
const comprador = await conta(EMAILS.comprador, "Comprador Exemplo");
const vLoja = await vendedor(loja, "loja", "Loja Exemplo (demonstração)", "11222333000181", "Taguatinga");
const vAuto = await vendedor(autonomo, "autonomo", "Autônomo Exemplo (demonstração)", "52998224725", "Ceilândia");

const carro = (carroceria, cor, itens) => ({ carroceria, cor, portas: 4, direcao: "Elétrica", itens, extras: ["IPVA pago", "Chave reserva"] });
const basico = ["Airbags", "Ar-condicionado", "Trava elétrica", "Vidro elétrico"];
const completo = [...basico, "Câmera de ré", "Central multimídia", "Rodas de liga leve", "Sensor de ré"];
const daLoja = [
  ["carro", "Chevrolet", "Onix", "1.0 Turbo LTZ", 2022, 31000, 78900, "Taguatinga", "automatico", "#35506b", carro("Hatch", "Prata", completo)],
  ["carro", "Volkswagen", "Polo", "1.0 TSI Highline", 2021, 44000, 82500, "Águas Claras", "automatico", "#4a5a48", carro("Hatch", "Branco", completo)],
  ["carro", "Toyota", "Corolla", "2.0 XEi", 2020, 58000, 109900, "Brasília", "automatico", "#3f3f46", carro("Sedã", "Preto", completo)],
  ["carro", "Jeep", "Compass", "1.3 T270 Longitude", 2023, 22000, 139900, "Guará", "automatico", "#1f4d4a", carro("SUV", "Cinza", completo)],
  ["carro", "Fiat", "Strada", "1.3 Freedom", 2022, 39000, 89900, "Samambaia", "manual", "#7a2e2e", carro("Picape", "Vermelho", basico)],
  ["carro", "Hyundai", "HB20", "1.0 Comfort", 2021, 47000, 64900, "Sobradinho", "manual", "#6b5b2a", carro("Hatch", "Branco", basico)],
  ["moto", "Honda", "CG 160", "Titan", 2023, 9000, 17900, "Taguatinga", "manual", "#6b4035", { cor: "Vermelho", cilindrada: 160, itens: ["Freios ABS", "Partida elétrica", "Painel digital"] }],
];
const doAutonomo = [
  ["carro", "Honda", "Civic", "1.8 LXL", 2010, 261000, 42900, "Ceilândia", "automatico", "#27272a", carro("Sedã", "Preto", [...basico, "Bancos de couro", "Câmera de ré"])],
  ["carro", "Fiat", "Uno", "1.0 Way", 2014, 118000, 28900, "Gama", "manual", "#55506b", carro("Hatch", "Azul", basico)],
  ["moto", "Yamaha", "Fazer 250", "ABS", 2021, 26000, 18500, "Ceilândia", "manual", "#1e3a8a", { cor: "Azul", cilindrada: 250, itens: ["Freios ABS", "Partida elétrica"] }],
];
const ids = [];
for (const d of daLoja) ids.push(await anunciar(loja, vLoja, d));
const idsAuto = [];
for (const d of doAutonomo) idsAuto.push(await anunciar(autonomo, vAuto, d));

// teste do chat: o comprador pergunta e cada vendedor responde
for (const [anuncio, vend, pergunta, resposta] of [[ids[0], loja, "Olá! O Onix ainda está disponível?", "Está sim! Quer vir ver amanhã? (teste)"], [idsAuto[0], autonomo, "Oi, aceita troca no Civic?", "Aceito avaliar. Qual é o seu carro? (teste)"]]) {
  const conversa = ok(await comprador.rpc("iniciar_conversa", { p_anuncio: anuncio, p_texto: pergunta, p_telefone: "61900000003" }));
  ok(await vend.rpc("enviar_chat", { p_conversa: conversa, p_texto: resposta }));
  const lidas = ok(await comprador.from("mensagens").select("texto").eq("conversa_id", conversa));
  console.error("chat:", lidas.length, "mensagens vistas pelo comprador");
}
