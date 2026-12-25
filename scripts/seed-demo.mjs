// Dados FICTÍCIOS, marcados como exemplo. Só roda em banco local.
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
if (!/127\.0\.0\.1|localhost/.test(url)) throw new Error("Seed de demonstração só em banco local");
const SENHA = "demo-local-123";
const opt = { auth: { persistSession: false } };
const srv = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY, opt);
const ok = (r) => { if (r.error) throw r.error; return r.data; };

async function conta(email, nome) {
  const r = await srv.auth.admin.createUser({ email, password: SENHA, email_confirm: true, user_metadata: { nome } });
  if (r.error && !/already/i.test(r.error.message)) throw r.error;
  const c = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, opt);
  const s = ok(await c.auth.signInWithPassword({ email, password: SENHA }));
  return { c, id: s.user.id };
}
const foto = (cor, texto) => sharp({ create: { width: 1200, height: 900, channels: 3, background: cor } })
  .composite([{ input: Buffer.from(`<svg width="1200" height="900"><text x="600" y="460" font-size="70" font-family="sans-serif" fill="white" text-anchor="middle">${texto}</text><text x="600" y="560" font-size="40" font-family="sans-serif" fill="white" text-anchor="middle">FOTO DE EXEMPLO</text></svg>`) }]).webp().toBuffer();

const admin = await conta("admin@demo.test", "Admin Demo");
ok(await srv.from("usuarios").update({ is_admin: true }).eq("id", admin.id));
const loja = await conta("loja@demo.test", "Loja Demo");
if (!ok(await srv.from("vendedores").select("id").eq("user_id", loja.id)).length) {
  const v = ok(await loja.c.rpc("criar_vendedor", { p_tipo: "loja", p_nome: "Loja Exemplo (demonstração)", p_cidade: "Taguatinga", p_whatsapp: "61900000000", p_documento: "11222333000181", p_endereco: "Endereço fictício, 100", p_responsavel: "Responsável Exemplo", p_horario: "Seg a sáb, 9h às 18h" }));
  ok(await admin.c.rpc("decidir_vendedor", { p_id: v, p_aprovar: true }));
  const carros = [
    ["carro", "Chevrolet", "Onix", "1.0 LT (exemplo)", 2022, 31000, 68900, "Taguatinga", "#35506b"],
    ["carro", "Volkswagen", "Polo", "MSI (exemplo)", 2021, 44000, 72500, "Águas Claras", "#4a5a48"],
    ["moto", "Honda", "CG 160", "Titan (exemplo)", 2023, 9000, 17900, "Ceilândia", "#6b4035"],
    ["carro", "Fiat", "Uno", "Way (exemplo)", 2014, 118000, 28900, "Gama", "#55506b"],
  ];
  for (const [tipo, marca, modelo, versao, ano, km, preco, cidade, cor] of carros) {
    const a = ok(await loja.c.from("anuncios").insert({ vendedor_id: v, tipo, marca, modelo, versao, ano, km, preco, cidade, cambio: "manual", combustivel: "flex", descricao: "Anúncio fictício para demonstração do sistema.", ficha: tipo === "moto" ? { cilindrada: 160, potencia_cv: 15, itens: ["Freios ABS"] } : { motor: "1.0 (exemplo)", potencia_cv: ano > 2020 ? 82 : 70, consumo_cidade: ano > 2021 ? 13 : 12, porta_malas_l: ano > 2021 ? 303 : 280, itens: ano > 2020 ? ["Ar-condicionado", "Airbags"] : ["Ar-condicionado"] } }).select("id").single());
    for (let i = 0; i < 3; i++) {
      const path = `${a.id}/${i}.webp`;
      const img = await foto(cor, `${marca} ${modelo} ${i + 1}`);
      ok(await srv.storage.from("fotos").upload(path, img, { contentType: "image/webp", upsert: true }));
      ok(await srv.storage.from("fotos").upload(path.replace(".webp", "_m.webp"), await sharp(img).resize(640, 480).webp().toBuffer(), { contentType: "image/webp", upsert: true }));
      ok(await srv.from("fotos_anuncio").insert({ anuncio_id: a.id, path, ordem: i, capa: i === 0 }));
    }
    ok(await loja.c.from("anuncios").update({ status: "ativo" }).eq("id", a.id));
  }
}
const vend = ok(await srv.from("vendedores").select("id").eq("user_id", loja.id).single()).id;
if (!ok(await loja.c.from("clientes_crm").select("id").eq("vendedor_id", vend).limit(1)).length) {
  const clientes = [
    ["Maria Aparecida dos Santos Albuquerque (exemplo)", "61900000011", "novo", "Volkswagen Polo MSI automático completo 2021"],
    ["Cliente Exemplo Dois", "61900000012", "conversando", "Onix 2022"],
    ["Cliente Exemplo Três", "61900000013", "financiamento", "CG 160"],
  ];
  for (const [nome, telefone, etapa, interesse] of clientes) {
    const c = ok(await loja.c.from("clientes_crm").insert({ vendedor_id: vend, nome, telefone, etapa, interesse, orcamento: 75000, consentimento_em: new Date().toISOString(), consentimento_origem: "balcao" }).select("id").single());
    ok(await loja.c.from("tarefas_lembretes").insert({ vendedor_id: vend, cliente_id: c.id, titulo: "Ligar para retornar a proposta (exemplo)", tipo: "ligar", vence_em: new Date(Date.now() - 3600_000).toISOString() }));
    const e = ok(await loja.c.from("etiquetas").select("id").eq("vendedor_id", vend).eq("nome", "exemplo"));
    const id = e[0]?.id ?? ok(await loja.c.from("etiquetas").insert({ vendedor_id: vend, nome: "exemplo" }).select("id").single()).id;
    ok(await loja.c.from("cliente_etiquetas").insert({ vendedor_id: vend, cliente_id: c.id, etiqueta_id: id }));
  }
}
console.log("Demonstração pronta. Contas: admin@demo.test e loja@demo.test (senha no topo deste arquivo).");
