// Dados EXTREMOS e fictícios para testar o layout. Só em banco local, depois do seed.
// Uso: node --env-file=.env.local tests/estresse.mjs
import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
if (!/127\.0\.0\.1|localhost/.test(url)) throw new Error("Só em banco local");
const opt = { auth: { persistSession: false } };
const srv = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY, opt);
const ok = (r) => { if (r.error) throw r.error; return r.data; };
const entrar = async (email) => {
  const c = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, opt);
  ok(await c.auth.signInWithPassword({ email, password: "demo-local-123" }));
  return c;
};

const loja = await entrar("loja@demo.test");
const v = ok(await srv.from("vendedores").select("id, slug").eq("nome_publico", "Loja Exemplo (demonstração)").single());
const SEMESPACO = "Supercalifragilisticoespialidosoautomotivo";
const fotos = ok(await srv.from("fotos_anuncio").select("path").order("path").limit(3));

ok(await srv.from("vendedores").update({ descricao: `${SEMESPACO}${SEMESPACO} descrição longa de exemplo. `.repeat(3), saudacao_chat: "Oi!" }).eq("id", v.id));
ok(await srv.from("lojas").update({ endereco: "Quadra Fictícia de Endereço Muito Comprido, Conjunto Exemplo, Bloco Z, Loja 1234, Taguatinga Norte", horario: "Segunda a sexta das 8h às 19h, sábado das 9h às 17h e domingo sob agendamento" }).eq("vendedor_id", v.id));

// 30 anúncios, para ter paginação
for (let i = 0; i < 30; i++) {
  const longo = i < 2;
  const a = ok(await loja.from("anuncios").insert({
    vendedor_id: v.id, tipo: "carro", marca: longo ? "Mercedes-Benz" : "Citroën", modelo: longo ? "Classe GLE 450 4MATIC Coupé AMG Line Night" : `C3 ${i}`,
    versao: longo ? SEMESPACO : "Exemplo", ano: 2020, km: longo ? 1999999 : 1000 * i, preco: longo ? 99999999 : 40000 + i, cidade: "Valparaíso de Goiás",
    cambio: "automatico", combustivel: "hibrido", descricao: longo ? `${SEMESPACO}${SEMESPACO}${SEMESPACO}` : "Fictício",
    ficha: longo ? { motor: "3.0 V6 Biturbo Híbrido Plug-in EQ", potencia_cv: 2000, consumo_cidade: 99, porta_malas_l: 3000, itens: ["Controle de estabilidade", "Manual do proprietário", "Central multimídia"] } : {},
  }).select("id").single());
  for (const [ordem, f] of fotos.entries()) {
    const path = a.id + "/" + ordem + ".webp";
    const b = srv.storage.from("fotos");
    ok(await b.copy(f.path, path));
    ok(await b.copy(f.path.replace(".webp", "_m.webp"), path.replace(".webp", "_m.webp")));
    ok(await srv.from("fotos_anuncio").insert({ anuncio_id: a.id, path, ordem, capa: ordem === 0 }));
  }
  if (longo) ok(await srv.from("anuncios").update({ fipe_valor: 99999999, fipe_mes: "dezembro de 2026", fipe_modelo: "CLASSE GLE 450 4MATIC COUPE 3.0 Bi-TB 367cv Aut. Híbrido" }).eq("id", a.id));
  ok(await loja.from("anuncios").update({ status: "ativo" }).eq("id", a.id));
}

const c = ok(await loja.from("clientes_crm").insert({
  vendedor_id: v.id, nome: `Maximiliano ${SEMESPACO} de Albuquerque (exemplo)`, telefone: "61900000099", etapa: "proposta",
  interesse: `Mercedes-Benz Classe GLE 450 4MATIC Coupé ${SEMESPACO}`, orcamento: 99999999, pagamento: "troca", troca_modelo: SEMESPACO, troca_ano: 2020,
  email: "um.endereco.de.email.extremamente.comprido.de.exemplo@dominio-ficticio-muito-longo.example", consentimento_em: new Date().toISOString(), consentimento_origem: "balcao",
}).select("id").single());
for (let i = 0; i < 4; i++) {
  const e = ok(await loja.from("etiquetas").insert({ vendedor_id: v.id, nome: `etiqueta-comprida-${i}-exemplo`.slice(0, 30) }).select("id").single());
  ok(await loja.from("cliente_etiquetas").insert({ vendedor_id: v.id, cliente_id: c.id, etiqueta_id: e.id }));
}
ok(await loja.from("tarefas_lembretes").insert({ vendedor_id: v.id, cliente_id: c.id, titulo: `Ligar ${SEMESPACO}${SEMESPACO} sobre a proposta`, tipo: "ligar", vence_em: new Date(Date.now() - 3600_000).toISOString() }));
ok(await loja.from("interacoes").insert({ vendedor_id: v.id, cliente_id: c.id, tipo: "anotacao", resumo: `${SEMESPACO}${SEMESPACO}${SEMESPACO}` }));
ok(await loja.from("whatsapp_templates").insert({ vendedor_id: v.id, nome: SEMESPACO, texto: `Oi {nome}, ${SEMESPACO}${SEMESPACO} sobre {veiculo}`, aprovado_em: new Date().toISOString() }));

// conversa com mensagem sem espaços
const comprador = await srv.auth.admin.createUser({ email: "estresse@demo.test", password: "demo-local-123", email_confirm: true, user_metadata: { nome: SEMESPACO } });
if (comprador.error) throw comprador.error;
const cb = await entrar("estresse@demo.test");
const alvo = ok(await srv.from("anuncios").select("id").eq("versao", SEMESPACO).limit(1).single());
const conversa = ok(await cb.rpc("iniciar_conversa", { p_anuncio: alvo.id, p_texto: `${SEMESPACO}${SEMESPACO}${SEMESPACO}`, p_telefone: "61900000098" }));
ok(await cb.from("favoritos").insert({ anuncio_id: alvo.id, user_id: comprador.data.user.id }));
ok(await cb.rpc("avaliar", { p_vendedor: v.id, p_nota: 5, p_comentario: `${SEMESPACO}${SEMESPACO}` }));
console.log(JSON.stringify({ anuncio: alvo.id, cliente: c.id, conversa, loja: v.slug }));
