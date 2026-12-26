// Regras críticas testadas contra o Supabase local, com usuários reais (inclusive "atacante").
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { config } from "dotenv";
import { beforeAll, describe, expect, it } from "vitest";

config({ path: ".env.local", quiet: true });
const URL = process.env.NEXT_PUBLIC_SUPABASE_URL!;
if (!/127\.0\.0\.1|localhost/.test(URL)) throw new Error("Testes só rodam em banco local");
const opts = { auth: { persistSession: false, autoRefreshToken: false } };
const srv = createClient(URL, process.env.SUPABASE_SERVICE_ROLE_KEY!, opts);
const anon = createClient(URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, opts);
const run = Date.now().toString().slice(-8);

async function usuario(nome: string) {
  const email = `${nome}-${run}@exemplo.test`;
  const { data, error } = await srv.auth.admin.createUser({ email, password: "senha-de-teste-123", email_confirm: true, user_metadata: { nome } });
  if (error) throw error;
  const c = createClient(URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!, opts);
  await c.auth.signInWithPassword({ email, password: "senha-de-teste-123" });
  return { c, id: data.user.id };
}
function ok<T>(r: { data: T; error: unknown }): T {
  if (r.error) throw r.error;
  return r.data;
}

let admin: Awaited<ReturnType<typeof usuario>>, a: typeof admin, b: typeof admin, auto: typeof admin;
let vA: string, vB: string, vAuto: string, anuncioA: string, clienteA: string, instA: string;

const novoVendedor = async (u: SupabaseClient, tipo: string, doc: string, nome: string) =>
  ok(await u.rpc("criar_vendedor", { p_tipo: tipo, p_nome: nome, p_cidade: "Brasília", p_whatsapp: "61999990000", p_documento: doc, p_endereco: "SIA Trecho 1", p_responsavel: "Resp Exemplo" })) as string;

async function anuncio(u: SupabaseClient, vendedor: string, fotos = 3) {
  const x = ok(await u.from("anuncios").insert({ vendedor_id: vendedor, tipo: "carro", marca: "Chevrolet", modelo: "Onix", ano: 2022, km: 30000, preco: 70000, cidade: "Brasília" }).select("id, codigo").single()) as { id: string; codigo: string };
  if (fotos) ok(await srv.from("fotos_anuncio").insert(Array.from({ length: fotos }, (_, i) => ({ anuncio_id: x.id, path: `${x.id}/${i}.webp`, ordem: i, capa: i === 0 }))));
  return x;
}
const publicar = (u: SupabaseClient, id: string) => u.from("anuncios").update({ status: "ativo" }).eq("id", id);
const meioDia = () => { const d = new Date(); d.setUTCHours(15, 0, 0, 0); while (d.getUTCDay() === 0 || d < new Date()) d.setUTCDate(d.getUTCDate() + 1); return d.toISOString(); };

beforeAll(async () => {
  [admin, a, b, auto] = await Promise.all([usuario("admin"), usuario("loja-a"), usuario("loja-b"), usuario("autonomo")]);
  ok(await srv.from("usuarios").update({ is_admin: true }).eq("id", admin.id));
  vA = await novoVendedor(a.c, "loja", "11" + run + "0001", "Loja Exemplo A");
  vB = await novoVendedor(b.c, "loja", "22" + run + "0001", "Loja Exemplo B");
  vAuto = await novoVendedor(auto.c, "autonomo", "333" + run, "Autônomo Exemplo");
});

describe("verificação e publicação", () => {
  it("vendedor não se autoaprova nem vira admin", async () => {
    expect((await a.c.from("vendedores").update({ status: "aprovado" }).eq("id", vA)).error).toBeTruthy();
    expect((await a.c.from("usuarios").update({ is_admin: true }).eq("id", a.id)).error).toBeTruthy();
    expect((await a.c.rpc("decidir_vendedor", { p_id: vA, p_aprovar: true })).error).toBeTruthy();
  });

  it("sem aprovação não publica", async () => {
    const x = await anuncio(a.c, vA);
    expect((await publicar(a.c, x.id)).error?.message).toMatch(/verificação/);
  });

  it("aprovado publica, mas não com menos de 3 fotos", async () => {
    for (const v of [vA, vB, vAuto]) ok(await admin.c.rpc("decidir_vendedor", { p_id: v, p_aprovar: true }));
    const semFoto = await anuncio(a.c, vA, 2);
    expect((await publicar(a.c, semFoto.id)).error?.message).toMatch(/fotos/);
    anuncioA = (await anuncio(a.c, vA)).id;
    ok(await publicar(a.c, anuncioA));
    expect(ok(await anon.from("anuncios").select("id").eq("id", anuncioA))).toHaveLength(1);
  });

  it("limite do autônomo vale mesmo com publicações simultâneas", async () => {
    const ids = [];
    for (let i = 0; i < 5; i++) ids.push((await anuncio(auto.c, vAuto)).id);
    const res = await Promise.all(ids.map((id) => publicar(auto.c, id)));
    expect(res.filter((r) => !r.error)).toHaveLength(3);
    expect(res.find((r) => r.error)?.error?.message).toMatch(/Limite de 3/);
  });

  it("vendedor aprovado não troca nome nem WhatsApp sozinho", async () => {
    expect((await a.c.from("vendedores").update({ whatsapp: "5561900009999" }).eq("id", vA)).error).toBeTruthy();
  });

  it("loja B não edita anúncio da loja A nem marca destaque", async () => {
    await b.c.from("anuncios").update({ preco: 1 }).eq("id", anuncioA);
    expect(ok(await anon.from("anuncios").select("preco").eq("id", anuncioA).single())).toMatchObject({ preco: 70000 });
    expect((await a.c.from("anuncios").update({ destaque: true }).eq("id", anuncioA)).error).toBeTruthy();
  });

  it("CPF e CNPJ não são lidos por terceiros", async () => {
    expect((await anon.from("vendedores_autonomos").select("cpf")).error).toBeTruthy();
    expect((await anon.from("lojas").select("cnpj")).error).toBeTruthy();
    expect(ok(await b.c.from("vendedores_autonomos").select("cpf"))).toHaveLength(0);
    expect(ok(await b.c.from("lojas").select("cnpj").eq("vendedor_id", vA))).toHaveLength(0);
  });

  it("cliente não grava foto direto no storage", async () => {
    const r = await a.c.storage.from("fotos").upload(`${anuncioA}/x.webp`, new Blob(["x"], { type: "image/webp" }));
    expect(r.error).toBeTruthy();
  });
});

describe("isolamento do CRM", () => {
  it("loja B não lê, altera, apaga nem anexa nada no cliente da loja A", async () => {
    const c = ok(await a.c.from("clientes_crm").insert({ vendedor_id: vA, nome: "João Exemplo", telefone: "(61) 98888-1111" }).select("id, telefone").single()) as { id: string; telefone: string };
    clienteA = c.id;
    expect(c.telefone).toBe("5561988881111");
    ok(await a.c.from("interacoes").insert({ vendedor_id: vA, cliente_id: c.id, tipo: "ligacao", resumo: "liguei" }));
    for (const t of ["clientes_crm", "interacoes", "historico_etapas", "notificacoes", "auditoria_envios"]) {
      expect(ok(await b.c.from(t).select("*").eq("vendedor_id", vA)), t).toHaveLength(0);
      expect((await anon.from(t).select("*")).error, t).toBeTruthy();
    }
    await b.c.from("clientes_crm").update({ nome: "invadido" }).eq("id", c.id);
    expect((await b.c.from("interacoes").insert({ vendedor_id: vB, cliente_id: c.id, tipo: "anotacao" })).error).toBeTruthy();
    expect((await b.c.from("interacoes").insert({ vendedor_id: vA, cliente_id: c.id, tipo: "anotacao" })).error).toBeTruthy();
    expect((await b.c.rpc("apagar_cliente", { p_cliente: c.id })).error).toBeTruthy();
    expect((await b.c.rpc("registrar_acesso", { p_cliente: c.id, p_acao: "viu" })).error).toBeTruthy();
    expect(ok(await a.c.from("clientes_crm").select("nome").eq("id", c.id).single())).toMatchObject({ nome: "João Exemplo" });
    expect(ok(await admin.c.from("clientes_crm").select("id").eq("id", c.id))).toHaveLength(0);
  });

  it("funil guarda histórico e exige motivo de perda", async () => {
    ok(await a.c.from("clientes_crm").update({ etapa: "conversando" }).eq("id", clienteA));
    expect((await a.c.from("clientes_crm").update({ etapa: "perdido" }).eq("id", clienteA)).error?.message).toMatch(/motivo/);
    expect(ok(await a.c.from("historico_etapas").select("para").eq("cliente_id", clienteA))).toHaveLength(2);
  });

  it("lead do anúncio cria cliente uma vez, sem sobrescrever o existente", async () => {
    const lead = (nome: string) => srv.rpc("registrar_lead", { p_anuncio: anuncioA, p_tipo: "whatsapp", p_chave_taxa: "t" + run, p_nome: nome, p_telefone: "61977772222", p_consentimento: "aceito" });
    ok(await lead("Maria Exemplo"));
    ok(await lead("Outro Nome"));
    const l = ok(await a.c.from("clientes_crm").select("nome, anuncio_origem_id").eq("telefone", "5561977772222"));
    expect(l).toEqual([{ nome: "Maria Exemplo", anuncio_origem_id: anuncioA }]);
    expect((await anon.rpc("registrar_lead", { p_anuncio: anuncioA, p_tipo: "whatsapp", p_chave_taxa: "x" })).error).toBeTruthy();
  });

  it("lembrete dispara uma vez só, na hora certa", async () => {
    const t = (venc: number) => a.c.from("tarefas_lembretes").insert({ vendedor_id: vA, cliente_id: clienteA, titulo: "Ligar", tipo: "ligar", vence_em: new Date(Date.now() + venc).toISOString() });
    ok(await t(-60_000)); ok(await t(3_600_000));
    await Promise.all([srv.rpc("processar_lembretes"), srv.rpc("processar_lembretes")]);
    await srv.rpc("processar_lembretes");
    expect(ok(await a.c.from("notificacoes").select("id").like("chave", "tarefa:%"))).toHaveLength(1);
  });
});

describe("WhatsApp", () => {
  const enviar = (extra: object = {}) => a.c.rpc("enfileirar_envio", { p_cliente: clienteA, p_texto: "Olá {nome}", ...extra });

  it("sem consentimento não enfileira", async () => {
    instA = "inst-a-" + run;
    ok(await srv.from("whatsapp_instancias").insert({ vendedor_id: vA, nome_instancia: instA, status: "conectado" }));
    expect((await enviar()).error?.message).toMatch(/consentimento/);
  });

  it("outra loja não dispara para o cliente da loja A", async () => {
    // consentimento não se grava direto na tabela: só pela função, com origem controlada
    expect((await a.c.from("clientes_crm").update({ consentimento_em: "2020-01-01", consentimento_texto: "inventado" }).eq("id", clienteA)).error).toBeTruthy();
    ok(await a.c.rpc("registrar_consentimento", { p_cliente: clienteA }));
    expect((await b.c.rpc("enfileirar_envio", { p_cliente: clienteA, p_texto: "spam" })).error).toBeTruthy();
    expect((await b.c.from("whatsapp_envios").insert({ vendedor_id: vA, destino: "cliente", texto: "x" })).error).toBeTruthy();
    expect((await a.c.rpc("reservar_envios")).error).toBeTruthy();
    expect((await a.c.from("whatsapp_instancias").update({ limite_hora: 1000 }).eq("vendedor_id", vA)).error).toBeTruthy();
  });

  it("fila respeita horário, intervalo e não entrega o mesmo envio duas vezes", async () => {
    const agora = meioDia();
    ok(await enviar({ p_quando: new Date(0).toISOString() }));
    const noite = new Date(agora); noite.setUTCHours(5);
    expect(ok(await srv.rpc("reservar_envios", { p_agora: noite.toISOString() }))).toHaveLength(0);
    const meus = async () => (ok(await srv.rpc("reservar_envios", { p_agora: agora })) as { nome_instancia: string; id: string; texto: string }[]).filter((x) => x.nome_instancia === instA);
    const [x, y] = await Promise.all([meus(), meus()]);
    const todos = [...x, ...y];
    expect(todos).toHaveLength(1);
    expect(todos[0].texto).toBe("Olá João");
    ok(await srv.rpc("concluir_envio", { p_id: todos[0].id, p_ok: true }));
    ok(await enviar({ p_quando: new Date(0).toISOString() }));
    expect(await meus()).toHaveLength(0); // intervalo mínimo
  });

  it("webhook é idempotente e SAIR bloqueia tudo, inclusive o que já estava na fila", async () => {
    const msg = (id: string, texto: string) => srv.rpc("receber_mensagem", { p_instancia: instA, p_mensagem_id: id, p_telefone: "556188881111", p_nome: "João", p_texto: texto });
    expect(ok(await msg("m1-" + run, "oi"))).toBe(true);
    expect(ok(await msg("m1-" + run, "oi"))).toBe(false);
    expect(ok(await a.c.from("interacoes").select("id").eq("cliente_id", clienteA).eq("tipo", "whatsapp_recebido"))).toHaveLength(1);
    ok(await msg("m2-" + run, "Sair"));
    expect(ok(await a.c.from("whatsapp_envios").select("id").eq("cliente_id", clienteA).eq("status", "na_fila"))).toHaveLength(0);
    expect((await enviar()).error?.message).toMatch(/não receber/);
    await a.c.from("clientes_crm").update({ opt_out_em: null }).eq("id", clienteA);
    expect((await enviar()).error?.message).toMatch(/não receber/);
  });

  it("apagar e recadastrar não desfaz o opt-out", async () => {
    ok(await a.c.rpc("apagar_cliente", { p_cliente: clienteA }));
    const c = ok(await a.c.from("clientes_crm").insert({ vendedor_id: vA, nome: "João de novo", telefone: "61988881111" }).select("opt_out_em").single()) as { opt_out_em: string | null };
    expect(c.opt_out_em).not.toBeNull();
  });

  it("opt-out vale também para o número sem o nono dígito", async () => {
    const c = ok(await a.c.from("clientes_crm").insert({ vendedor_id: vA, nome: "Sem nono", telefone: "6188881111" }).select("opt_out_em").single()) as { opt_out_em: string | null };
    expect(c.opt_out_em).not.toBeNull();
  });

  it("não guarda conversa com quem não é cliente", async () => {
    ok(await srv.rpc("receber_mensagem", { p_instancia: instA, p_mensagem_id: "p-" + run, p_telefone: "5561911112222", p_nome: "", p_texto: "assunto pessoal", p_de_mim: true }));
    expect(ok(await a.c.from("whatsapp_recebidas").select("mensagem, remetente").eq("mensagem_id", "p-" + run).single())).toEqual({ mensagem: null, remetente: null });
  });

  it("mensagem com código do anúncio cria lead ligado a ele", async () => {
    const { codigo } = ok(await a.c.from("anuncios").select("codigo").eq("id", anuncioA).single()) as { codigo: string };
    ok(await srv.rpc("receber_mensagem", { p_instancia: instA, p_mensagem_id: "m3-" + run, p_telefone: "5561966663333", p_nome: "Ana", p_texto: `Vi o Onix (cód. ${codigo})` }));
    expect(ok(await a.c.from("clientes_crm").select("etapa, origem, anuncio_origem_id").eq("telefone", "5561966663333"))).toEqual([{ etapa: "conversando", origem: "marketplace", anuncio_origem_id: anuncioA }]);
  });

  it("regra só envia com modelo aprovado e uma vez por silêncio", async () => {
    const t = ok(await a.c.from("whatsapp_templates").insert({ vendedor_id: vA, nome: "retomada", texto: "Oi {nome}" }).select("id").single()) as { id: string };
    ok(await a.c.from("whatsapp_regras").insert({ vendedor_id: vA, template_id: t.id, gatilho: "sem_resposta", dias: 2 }));
    const c = ok(await a.c.from("clientes_crm").insert({ vendedor_id: vA, nome: "Pedro", telefone: "61955554444", etapa: "conversando" }).select("id").single()) as { id: string };
    ok(await a.c.rpc("registrar_consentimento", { p_cliente: c.id }));
    ok(await srv.from("clientes_crm").update({ ultima_enviada_em: new Date(Date.now() - 5 * 86_400_000).toISOString() }).eq("id", c.id));
    const fila = async () => ok(await a.c.from("whatsapp_envios").select("texto").eq("cliente_id", c.id)) as { texto: string }[];
    ok(await srv.rpc("aplicar_regras", { p_agora: meioDia() }));
    expect(await fila()).toHaveLength(0);
    ok(await a.c.from("whatsapp_templates").update({ aprovado_em: new Date().toISOString() }).eq("id", t.id));
    ok(await srv.rpc("aplicar_regras", { p_agora: meioDia() }));
    ok(await srv.rpc("aplicar_regras", { p_agora: meioDia() }));
    expect(await fila()).toHaveLength(1);
    expect((await fila())[0].texto).toMatch(/SAIR/);
    ok(await srv.from("clientes_crm").update({ ultima_recebida_em: new Date(Date.now() + 1000).toISOString() }).eq("id", c.id));
    const depois = new Date(Date.parse(meioDia()) + 3_600_000).toISOString(); // fora do intervalo mínimo
    ok(await srv.rpc("reservar_envios", { p_agora: depois }));
    expect(ok(await a.c.from("whatsapp_envios").select("status, erro").eq("cliente_id", c.id).single())).toMatchObject({ status: "cancelado" });
  });
});

describe("moderação", () => {
  it("removido some da busca e o dono não republica", async () => {
    ok(await srv.rpc("registrar_denuncia", { p_anuncio: anuncioA, p_motivo: "golpe", p_detalhe: "", p_chave_taxa: run }));
    const d = ok(await admin.c.from("denuncias").select("id").eq("anuncio_id", anuncioA).single()) as { id: string };
    ok(await admin.c.rpc("resolver_denuncia", { p_id: d.id, p_procedente: true }));
    expect(ok(await anon.from("anuncios").select("id").eq("id", anuncioA))).toHaveLength(0);
    expect((await publicar(a.c, anuncioA)).error?.message).toMatch(/moderação/);
  });

  it("banido perde o acesso ao CRM e o documento não se recadastra", async () => {
    ok(await admin.c.rpc("banir_vendedor", { p_id: vB, p_motivo: "teste" }));
    expect((await b.c.from("clientes_crm").insert({ vendedor_id: vB, nome: "x", telefone: "61900000000" })).error).toBeTruthy();
    const novo = await usuario("loja-b2");
    const r = await novo.c.rpc("criar_vendedor", { p_tipo: "loja", p_nome: "Nova", p_cidade: "Brasília", p_whatsapp: "61999990000", p_documento: "22" + run + "0001", p_endereco: "x", p_responsavel: "y" });
    expect(r.error?.message).toMatch(/não permitido/);
  });
});

describe("chat, localização e loja", () => {
  let comprador: typeof admin, intruso: typeof admin, ad: string, conv: string;
  beforeAll(async () => {
    [comprador, intruso] = await Promise.all([usuario("comprador"), usuario("intruso")]);
    ad = (await anuncio(a.c, vA)).id;
    ok(await publicar(a.c, ad));
  });
  const iniciar = (u: typeof admin, extra: object = {}) => u.c.rpc("iniciar_conversa", { p_anuncio: ad, p_texto: "Ainda disponível?", p_telefone: "61933332222", p_orcamento: 80000, p_pagamento: "financiado", ...extra });

  it("primeira mensagem cria conversa, cliente no CRM e saudação", async () => {
    ok(await a.c.from("vendedores").update({ saudacao_chat: "Oi! Já vamos responder." }).eq("id", vA));
    conv = ok(await iniciar(comprador)) as string;
    expect(ok(await comprador.c.from("mensagens").select("texto, automatica").eq("conversa_id", conv).order("id"))).toEqual([{ texto: "Ainda disponível?", automatica: false }, { texto: "Oi! Já vamos responder.", automatica: true }]);
    expect(ok(await a.c.from("clientes_crm").select("orcamento, pagamento, consentimento_em").eq("telefone", "5561933332222"))).toEqual([{ orcamento: 80000, pagamento: "financiado", consentimento_em: null }]);
    expect(ok(await iniciar(comprador))).toBe(conv);
  });

  it("completa o perfil de quem já era cliente sem sobrescrever", async () => {
    const tel = "5561944445555";
    ok(await a.c.from("clientes_crm").insert({ vendedor_id: vA, nome: "Antigo", telefone: tel, orcamento: 50000 }));
    const outro = await usuario("antigo");
    ok(await outro.c.rpc("iniciar_conversa", { p_anuncio: ad, p_texto: "Oi", p_telefone: tel, p_orcamento: 90000, p_pagamento: "troca", p_troca: "Gol" }));
    expect(ok(await a.c.from("clientes_crm").select("orcamento, pagamento, troca_modelo").eq("telefone", tel))).toEqual([{ orcamento: 50000, pagamento: "troca", troca_modelo: "Gol" }]);
  });

  it("terceiros não leem nem escrevem na conversa", async () => {
    for (const x of [intruso, b]) {
      expect(ok(await x.c.from("conversas").select("id").eq("id", conv))).toHaveLength(0);
      expect(ok(await x.c.from("mensagens").select("id").eq("conversa_id", conv))).toHaveLength(0);
      expect((await x.c.rpc("enviar_chat", { p_conversa: conv, p_texto: "oi" })).error).toBeTruthy();
    }
    expect((await anon.from("mensagens").select("id")).error).toBeTruthy();
    expect((await comprador.c.from("mensagens").insert({ conversa_id: conv, de_vendedor: true, texto: "fingindo ser a loja" })).error).toBeTruthy();
    expect((await iniciar(a)).error?.message).toMatch(/seu/);
  });

  it("os dois lados conversam e há limite contra spam", async () => {
    ok(await a.c.rpc("enviar_chat", { p_conversa: conv, p_texto: "Disponível sim" }));
    expect(ok(await a.c.from("conversas").select("ultima_de_vendedor").eq("id", conv).single())).toEqual({ ultima_de_vendedor: true });
    const r = [];
    for (let i = 0; i < 25; i++) r.push(await comprador.c.rpc("enviar_chat", { p_conversa: conv, p_texto: "x" }));
    expect(r.some((x) => /Muitas/.test(x.error?.message ?? ""))).toBe(true);
  });

  it("busca por raio a partir de um ponto", async () => {
    ok(await a.c.from("anuncios").update({ lat: -15.8333, lng: -48.0571 }).eq("id", ad));
    expect(ok(await anon.from("anuncios").select("lat, lng").eq("id", ad).single())).toEqual({ lat: -15.83, lng: -48.06 });
    const perto = async (raio: number) => (ok(await anon.rpc("anuncios_perto", { p_lat: -15.83, p_lng: -48.06, p_raio: raio })) as { id: string }[]).some((x) => x.id === ad);
    expect(await perto(5)).toBe(true);
    const longe = async (raio: number) => (ok(await anon.rpc("anuncios_perto", { p_lat: -16.68, p_lng: -49.25, p_raio: raio })) as { id: string }[]).some((x) => x.id === ad);
    expect(await longe(100)).toBe(false);
    expect(await longe(300)).toBe(true);
  });

  it("endereço da loja é único e validado", async () => {
    expect((await a.c.rpc("alterar_endereco_loja", { p_slug: "Com Espaço" })).error).toBeTruthy();
    ok(await a.c.rpc("alterar_endereco_loja", { p_slug: "loja-a-" + run }));
    expect((await auto.c.rpc("alterar_endereco_loja", { p_slug: "loja-a-" + run })).error?.message).toMatch(/em uso/);
    expect((await anon.rpc("alterar_endereco_loja", { p_slug: "x-y-z" })).error).toBeTruthy();
    expect((await a.c.rpc("limitar_acao", { p_chave: "x", p_max: 1, p_segundos: 1 })).error).toBeTruthy();
  });

  it("apagar o cliente apaga a conversa dele", async () => {
    const c = ok(await a.c.from("clientes_crm").select("id").eq("telefone", "5561933332222").single()) as { id: string };
    ok(await a.c.rpc("apagar_cliente", { p_cliente: c.id }));
    expect(ok(await comprador.c.from("conversas").select("id").eq("id", conv))).toHaveLength(0);
  });
});

describe("FIPE e ficha", () => {
  it("o vendedor não grava valor FIPE e a troca de veículo apaga a referência", async () => {
    const ad = (await anuncio(a.c, vA)).id;
    expect((await a.c.from("anuncios").update({ fipe_valor: 1 }).eq("id", ad)).error).toBeTruthy();
    ok(await srv.from("anuncios").update({ fipe_valor: 50000, fipe_mes: "teste" }).eq("id", ad));
    ok(await a.c.from("anuncios").update({ ficha: { motor: "1.0" } }).eq("id", ad));
    expect(ok(await a.c.from("anuncios").select("fipe_valor").eq("id", ad).single())).toEqual({ fipe_valor: 50000 });
    ok(await a.c.from("anuncios").update({ ano: 2015 }).eq("id", ad));
    expect(ok(await a.c.from("anuncios").select("fipe_valor").eq("id", ad).single())).toEqual({ fipe_valor: null });
    expect((await a.c.from("anuncios").update({ ficha: [1] }).eq("id", ad)).error).toBeTruthy();
  });
});

describe("loja, métricas, atendimento e agendamento", () => {
  const visitante = "visitante-" + run;
  let d: Awaited<ReturnType<typeof usuario>>, vD: string;
  beforeAll(async () => {
    d = await usuario("loja-d");
    vD = await novoVendedor(d.c, "loja", "44" + run + "0001", "Loja Métricas");
    ok(await admin.c.rpc("decidir_vendedor", { p_id: vD, p_aprovar: true }));
  });
  const evento = (tipo: string, extra: object = {}) => srv.rpc("registrar_evento", { p_tipo: tipo, p_visitante: visitante, p_chave_taxa: "t" + run, ...extra });

  it("endereço da loja sai do nome e não aceita palavra reservada", async () => {
    const v = ok(await anon.from("vendedores").select("slug").eq("id", vD).single()) as { slug: string };
    expect(v.slug).toMatch(/^lojametricas[0-9]*$/);
    expect((await d.c.rpc("alterar_endereco_loja", { p_slug: "painel" })).error?.message).toMatch(/reservado/);
  });

  it("conta visita uma vez, clique e tempo; ignora o dono; isola entre lojas", async () => {
    const x = (await anuncio(a.c, vA)).id;
    ok(await publicar(a.c, x));
    for (let i = 0; i < 3; i++) ok(await evento("visita", { p_anuncio: x }));
    ok(await evento("foto", { p_anuncio: x }));
    ok(await evento("whatsapp", { p_anuncio: x }));
    ok(await evento("tempo", { p_anuncio: x, p_segundos: 40 }));
    ok(await evento("visita", { p_anuncio: x, p_user: a.id, p_visitante: "dono-" + run + "xx" }));
    const painel = ok(await a.c.rpc("desempenho", { p_vendedor: vA, p_dias: 7 })) as { anuncios: { id: string; visitas: number; fotos: number; whatsapp: number; tempo: number }[] };
    expect(painel.anuncios.find((n) => n.id === x)).toMatchObject({ visitas: 1, fotos: 1, whatsapp: 1, tempo: 40 });
    expect((await d.c.rpc("desempenho", { p_vendedor: vA })).error).toBeTruthy();
    expect(ok(await d.c.from("eventos").select("id").eq("vendedor_id", vA))).toHaveLength(0);
    expect((await anon.from("eventos").select("id")).error).toBeTruthy();
    expect((await anon.rpc("registrar_evento", { p_tipo: "visita", p_visitante: visitante, p_chave_taxa: "x", p_anuncio: x })).error).toBeTruthy();
  });

  it("responde quem chamou primeiro, uma vez por dia, e respeita SAIR", async () => {
    const m = ok(await d.c.from("whatsapp_templates").insert({ vendedor_id: vD, nome: "Auto", texto: "Olá {nome}, sobre {veiculo}", aprovado_em: new Date().toISOString() }).select("id").single()) as { id: string };
    ok(await d.c.from("whatsapp_regras").insert({ vendedor_id: vD, gatilho: "primeira_resposta", template_id: m.id, dias: 1 }));
    const inst = "sdr-" + run;
    ok(await srv.from("whatsapp_instancias").insert({ vendedor_id: vD, nome_instancia: inst, status: "conectado", intervalo_seg: 30 }));
    const msg = (id: string, fone: string, texto: string) => srv.rpc("receber_mensagem", { p_instancia: inst, p_mensagem_id: id, p_telefone: fone, p_nome: "Bia Exemplo", p_texto: texto });
    ok(await msg("s1-" + run, "5561955554444", "Oi, vocês financiam?"));
    ok(await msg("s2-" + run, "5561955554444", "Alô?"));
    const fila = async () => ok(await d.c.from("whatsapp_envios").select("texto, status, erro").eq("vendedor_id", vD).eq("destino", "cliente")) as { texto: string; status: string }[];
    expect(await fila()).toHaveLength(1);
    expect((await fila())[0].texto).toContain("Olá Bia");
    expect(ok(await d.c.from("clientes_crm").select("pagamento").eq("telefone", "5561955554444").single())).toMatchObject({ pagamento: "financiado" });
    // sai mesmo fora do horário comercial (domingo de madrugada), porque foi a pessoa que chamou
    const r = ok(await srv.rpc("reservar_envios", { p_agora: new Date(Date.now() + 1000).toISOString() })) as { nome_instancia: string }[];
    expect(r.filter((x) => x.nome_instancia === inst)).toHaveLength(1);
    ok(await msg("s3-" + run, "5561955553333", "SAIR"));
    expect(await fila()).toHaveLength(1);
  });

  it("mensagem agendada exige consentimento, segue o lembrete e não trava a conversa de hoje", async () => {
    const c = ok(await d.c.from("clientes_crm").insert({ vendedor_id: vD, nome: "Caio Exemplo", telefone: "61977770000" }).select("id").single()) as { id: string };
    const quando = new Date(Date.now() + 200 * 86_400_000).toISOString();
    const agendar = (u = d.c) => u.rpc("agendar_mensagem", { p_cliente: c.id, p_titulo: "Retornar", p_quando: quando, p_texto: "Oi Caio" });
    expect((await agendar()).error?.message).toMatch(/consentimento/);
    expect(ok(await d.c.from("tarefas_lembretes").select("id").eq("cliente_id", c.id))).toHaveLength(0);
    ok(await d.c.rpc("registrar_consentimento", { p_cliente: c.id }));
    expect((await agendar(a.c)).error).toBeTruthy();
    ok(await agendar());
    ok(await d.c.rpc("enfileirar_envio", { p_cliente: c.id, p_texto: "mensagem de hoje" }));
    const t = ok(await d.c.from("tarefas_lembretes").select("id").eq("cliente_id", c.id).single()) as { id: string };
    ok(await d.c.from("tarefas_lembretes").update({ status: "concluida" }).eq("id", t.id));
    expect(ok(await d.c.from("whatsapp_envios").select("status").eq("tarefa_id", t.id).single())).toMatchObject({ status: "cancelado" });
  });
});

describe("visitas na loja oficial", () => {
  // próximo dia útil (seg a sáb) daqui a `dias`, na hora de Brasília pedida
  const em = (dias: number, hora = "10:00") => {
    const d = new Date(Date.now() + dias * 86_400_000 - 3 * 3600_000);
    if (d.getUTCDay() === 0) d.setUTCDate(d.getUTCDate() + 1);
    return new Date(`${d.toISOString().slice(0, 10)}T${hora}:00-03:00`).toISOString();
  };
  let c1: Awaited<ReturnType<typeof usuario>>, c2: typeof c1, carro: string, deAuto: string, visita: string;
  const pedir = (u: typeof c1, anuncio: string, quando: string, tel = "61988887771") =>
    u.c.rpc("agendar_visita", { p_anuncio: anuncio, p_quando: quando, p_telefone: tel, p_consentiu: true });
  const ler = async () => ok(await srv.from("visitas").select("*").eq("id", visita).single()) as Record<string, string | null>;
  const tarefa = async () => ok(await srv.from("tarefas_lembretes").select("status, titulo").eq("id", (await ler()).tarefa_id!).single()) as { status: string; titulo: string };

  beforeAll(async () => {
    [c1, c2] = await Promise.all([usuario("visitante-1"), usuario("visitante-2")]);
    carro = (await anuncio(a.c, vA)).id;
    ok(await publicar(a.c, carro));
    deAuto = (await srv.from("anuncios").select("id").eq("vendedor_id", vAuto).eq("status", "ativo").limit(1).single()).data!.id as string;
  });

  it("recusa autônomo, a própria loja, horário fora da regra e gravação direta", async () => {
    expect((await pedir(c1, deAuto, em(3))).error?.message).toMatch(/lojas oficiais/);
    expect((await pedir(a, carro, em(3))).error?.message).toMatch(/é seu/);
    expect((await pedir(c1, carro, new Date(Date.now() + 600_000).toISOString())).error?.message).toMatch(/antecedência/);
    expect((await pedir(c1, carro, em(40))).error?.message).toMatch(/30 dias/);
    expect((await pedir(c1, carro, em(3, "22:00"))).error?.message).toMatch(/entre 8h e 18h/);
    expect((await pedir(c1, carro, em(3, "10:10"))).error?.message).toMatch(/meia em meia/);
    expect((await c1.c.from("visitas").insert({ vendedor_id: vA, comprador_id: c1.id, veiculo: "x", loja: "x", comprador_nome: "x", quando: em(3) })).error).toBeTruthy();
    expect((await anon.rpc("agendar_visita", { p_anuncio: carro, p_quando: em(3) })).error).toBeTruthy();
  });

  it("pedido cria cliente, chat, aviso e tarefa; só os dois lados enxergam", async () => {
    visita = ok(await pedir(c1, carro, em(3))) as unknown as string;
    const v = await ler();
    expect(v.status).toBe("pendente");
    expect(v.cliente_id && v.conversa_id && v.tarefa_id).toBeTruthy();
    expect((await tarefa()).titulo).toMatch(/confirmar/);
    expect(ok(await c1.c.from("visitas").select("id"))).toHaveLength(1);
    expect(ok(await a.c.from("visitas").select("id"))).toHaveLength(1);
    expect(ok(await c2.c.from("visitas").select("id"))).toHaveLength(0);
    expect(ok(await b.c.from("visitas").select("id"))).toHaveLength(0);
  });

  it("não deixa marcar duas vezes nem em cima de outra pessoa", async () => {
    expect((await pedir(c1, carro, em(5))).error?.message).toMatch(/já tem uma visita/);
    expect((await pedir(c2, carro, em(3, "10:30"), "61988887772")).error?.message).toMatch(/reservado/);
  });

  it("estranho não mexe e comprador não confirma a própria visita", async () => {
    for (const u of [c2, b]) expect((await u.c.rpc("responder_visita", { p_id: visita, p_acao: "cancelar" })).error?.message).toMatch(/restrito/);
    expect((await c1.c.rpc("responder_visita", { p_id: visita, p_acao: "confirmar" })).error?.message).toMatch(/Só a loja/);
    expect((await c2.c.rpc("remarcar_visita", { p_id: visita, p_quando: em(4) })).error?.message).toMatch(/restrito/);
  });

  it("confirmar, lembrar na véspera uma única vez, remarcar e cancelar", async () => {
    ok(await srv.from("whatsapp_instancias").upsert({ vendedor_id: vA, nome_instancia: "visita-" + run, status: "conectado" }, { onConflict: "vendedor_id", ignoreDuplicates: true }));
    const fila = async () => ok(await srv.from("whatsapp_envios").select("status").like("chave", `visita:${visita}:%`)) as { status: string }[];
    ok(await a.c.rpc("responder_visita", { p_id: visita, p_acao: "confirmar" }));
    expect((await ler()).status).toBe("confirmada");
    // confirmação, véspera e 2h antes, só porque houve consentimento
    expect((await fila()).filter((e) => e.status === "na_fila")).toHaveLength(3);
    expect((await tarefa()).titulo).toMatch(/^Visita \d/);
    // chegou a véspera
    ok(await srv.from("visitas").update({ quando: new Date(Date.now() + 20 * 3600_000).toISOString() }).eq("id", visita));
    expect(ok(await srv.rpc("lembrar_visitas"))).toBe(1);
    expect(ok(await srv.rpc("lembrar_visitas"))).toBe(0);
    const msgs = ok(await c1.c.from("mensagens").select("texto").eq("conversa_id", (await ler()).conversa_id!)) as { texto: string }[];
    expect(msgs.filter((m) => m.texto.startsWith("Lembrete:"))).toHaveLength(1);

    ok(await c1.c.rpc("remarcar_visita", { p_id: visita, p_quando: em(6, "15:00") }));
    expect((await ler()).status).toBe("pendente");
    ok(await a.c.rpc("responder_visita", { p_id: visita, p_acao: "confirmar" }));
    ok(await c1.c.rpc("responder_visita", { p_id: visita, p_acao: "cancelar", p_motivo: "Imprevisto" }));
    expect((await fila()).filter((e) => e.status === "na_fila")).toHaveLength(0);
    const v = await ler();
    expect([v.status, v.cancelada_por, v.motivo]).toEqual(["cancelada", "comprador", "Imprevisto"]);
    expect((await tarefa()).status).toBe("cancelada");
    expect((await a.c.rpc("responder_visita", { p_id: visita, p_acao: "confirmar" })).error?.message).toMatch(/encerrada/);
    // o horário volta a ficar livre
    ok(await pedir(c2, carro, em(6, "15:00"), "61988887772"));
  });

  it("pedido sem resposta vence sozinho", async () => {
    ok(await srv.from("visitas").update({ quando: new Date(Date.now() - 60_000).toISOString() }).eq("comprador_id", c2.id));
    ok(await srv.rpc("lembrar_visitas"));
    expect(ok(await c2.c.from("visitas").select("status").single())).toEqual({ status: "expirada" });
  });
});
