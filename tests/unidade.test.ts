import { describe, expect, it } from "vitest";
import { camposFaltando, combinam, sugerir, ultimoContato, type ClienteCerebro } from "../src/lib/cerebro";
import { cnpjValido, cpfValido } from "../src/lib/documentos";
import { numeroBR } from "../src/lib/numero";
import { dicas, duracao } from "../src/lib/dicas";
import { parcela, simularCompra, simularRefinanciamento } from "../src/lib/financiamento";
import { parecidos } from "../src/lib/similares";
import { comparar, type Comparavel } from "../src/lib/comparar";
import { lerFicha } from "../src/lib/ficha";
import { lerPref, paraVoce } from "../src/lib/preferencias";

const agora = Date.parse("2026-12-20T15:00:00Z");
const ha = (d: number) => new Date(agora - d * 86_400_000).toISOString();
const c = (x: Partial<ClienteCerebro> = {}): ClienteCerebro => ({
  nome: "João Silva", etapa: "novo", interesse: "Onix 2022", orcamento: null, pagamento: "", troca_modelo: "", opt_out_em: null,
  consentimento_em: null, criado_em: ha(0), etapa_desde: ha(0), ultima_recebida_em: null, ultima_enviada_em: null, ...x,
});
const ctx = { agora, tarefas: [] as { vence_em: string }[] };

describe("valores digitados", () => {
  it.each([["98.500", 98500], ["98.500,90", 98500.9], ["98500.00", 98500], ["R$ 1.250.000", 1250000], ["75000", 75000], ["", null], ["abc", null]])("%s", (t, n) => expect(numeroBR(t as string)).toBe(n));
});
describe("documentos", () => {
  it("recusa CPF e CNPJ falsos", () => {
    expect(cpfValido("529.982.247-25")).toBe(true);
    expect(cpfValido("111.111.111-11")).toBe(false);
    expect(cpfValido("529.982.247-24")).toBe(false);
    expect(cnpjValido("11.222.333/0001-81")).toBe(true);
    expect(cnpjValido("11.222.333/0001-80")).toBe(false);
  });
});
describe("cérebro", () => {
  it("chat pendente vence tudo", () => expect(sugerir(c(), { ...ctx, chatPendente: true })?.acao).toBe("Responder no chat"));
  it("lead novo pede primeiro contato", () => expect(sugerir(c(), ctx)?.acao).toBe("Fazer o primeiro contato"));
  it("mensagem sem retorno", () => expect(sugerir(c({ etapa: "conversando", ultima_recebida_em: ha(1) }), ctx)?.acao).toBe("Responder agora"));
  it("contato registrado depois da mensagem tira da fila de resposta", () =>
    expect(sugerir(c({ etapa: "conversando", ultima_recebida_em: ha(1) }), { ...ctx, ultimoContato: ha(0) })?.acao).not.toBe("Responder agora"));
  it("tarefa atrasada", () => expect(sugerir(c({ etapa: "proposta" }), { agora, tarefas: [{ vence_em: ha(1) }] })?.acao).toBe("Fazer a tarefa atrasada"));
  it("nunca sugere mensagem para quem pediu para parar", () => expect(sugerir(c({ opt_out_em: ha(1) }), ctx)?.mensagem).toBe(""));
  it("venda encerrada não aparece", () => expect(sugerir(c({ etapa: "fechado" }), ctx)).toBeNull());
  it("aponta o que falta no perfil", () => expect(camposFaltando(c({ pagamento: "troca" }))).toEqual(["orçamento", "veículo da troca", "autorização de contato"]));
  it("sugere carro dentro do orçamento", () => {
    const estoque = [{ id: "1", marca: "Chevrolet", modelo: "Onix", ano: 2022, preco: 70000 }, { id: "2", marca: "Toyota", modelo: "Corolla", ano: 2023, preco: 140000 }];
    expect(combinam(c({ orcamento: 75000 }), estoque).map((a) => a.id)).toEqual(["1"]);
    expect(combinam(c({ interesse: "" }), estoque)).toEqual([]);
  });
});

describe("comparador", () => {
  const v = (x: Partial<Comparavel>): Comparavel => ({ preco: 70000, ano: 2022, km: 30000, cambio: "manual", combustivel: "flex", cidade: "Gama", fipe_valor: null, fipe_mes: null, ficha: {}, ...x });
  const de = (l: ReturnType<typeof comparar>, n: string) => l.find((x) => x.nome === n);
  it("marca quem leva vantagem em cada dado", () => {
    const l = comparar([v({ preco: 60000, ano: 2020 }), v({ km: 50000 })]);
    expect(de(l, "Preço")?.melhores).toEqual([true, false]);
    expect(de(l, "Ano")?.melhores).toEqual([false, true]);
    expect(de(l, "Quilometragem")?.melhores).toEqual([true, false]);
  });
  it("sem dado dos dois lados não há vantagem nem linha inventada", () => {
    const l = comparar([v({ ficha: { potencia_cv: 100 } }), v({})]);
    expect(de(l, "Potência")).toMatchObject({ valores: ["100 cv", "não informado"], melhores: [false, false] });
    expect(de(l, "Tabela FIPE")).toBeUndefined();
    expect(de(l, "Porta-malas")).toBeUndefined();
  });
  it("preço contra a FIPE", () => {
    const l = comparar([v({ preco: 90, fipe_valor: 100, fipe_mes: "x" }), v({ preco: 110, fipe_valor: 100, fipe_mes: "x" })]);
    expect(de(l, "Preço em relação à FIPE")).toMatchObject({ valores: ["10,0% abaixo", "10,0% acima"], melhores: [true, false] });
  });
  it("ficha adulterada não quebra a página", () => {
    expect(lerFicha({ potencia_cv: "abc", motor: 5, itens: ["<script>", "Airbags"] })).toEqual({ itens: ["Airbags"] });
    expect(lerFicha(null)).toEqual({});
  });
});
describe("para você", () => {
  const item = (tipo: string, preco: number, marca: string, ano = 2022) => ({ tipo, preco, marca, ano, cambio: "manual" });
  it("filtra por tipo e orçamento e põe a marca preferida primeiro", () => {
    const p = lerPref(JSON.stringify({ tipo: "carro", preco_max: "80.000", marcas: ["Fiat"] }))!;
    expect(paraVoce(p, [item("carro", 70000, "VW"), item("moto", 10000, "Fiat"), item("carro", 75000, "Fiat"), item("carro", 200000, "Fiat")]).map((a) => a.marca)).toEqual(["Fiat", "VW"]);
  });
  it("cookie inválido é ignorado", () => {
    expect(lerPref("{")).toBeNull();
    expect(lerPref(undefined)).toBeNull();
    expect(lerPref(JSON.stringify({ tipo: "barco" }))).toBeNull();
  });
});

describe("último contato", () => {
  it("conta a resposta no chat e ignora o que o cliente mandou", () => {
    expect(ultimoContato([{ tipo: "lead", criado_em: "2026-12-03" }], [{ ultima_de_vendedor: true, ultima_em: "2026-12-02" }])).toBe("2026-12-02");
    expect(ultimoContato([], [{ ultima_de_vendedor: false, ultima_em: "2026-12-02" }])).toBeUndefined();
  });
});

describe("financiamento", () => {
  it("parcela da tabela Price", () => {
    expect(parcela(10000, 2, 12)).toBeCloseTo(945.6, 1);
    expect(parcela(1200, 0, 12)).toBe(100);
    expect(parcela(0, 2, 12)).toBe(0);
  });
  it("com e sem entrada", () => {
    expect(simularCompra(70000, 0, 2).financiado).toBe(70000);
    expect(simularCompra(70000, 20000, 2).financiado).toBe(50000);
    expect(simularCompra(70000, 90000, 2).prazos[0].parcela).toBe(0);
  });
  it("refinanciamento desconta o que ainda se deve", () => {
    expect(simularRefinanciamento(100000, 70, 20000, 2)).toMatchObject({ credito: 70000, liberado: 50000 });
    const semSobra = simularRefinanciamento(100000, 70, 80000, 2);
    expect([semSobra.liberado, semSobra.prazos[0].parcela]).toEqual([0, 0]);
    expect(simularRefinanciamento(100000, 500, 0, 2).credito).toBe(90000);
  });
});
describe("parecidos", () => {
  const a = (id: string, x: object = {}) => ({ id, tipo: "carro", preco: 70000, ano: 2021, km: 40000, cambio: "manual", combustivel: "flex", ...x });
  it("mesmo tipo, faixa de preço e ano; o mais próximo primeiro", () => {
    const r = parecidos([a("base")], [a("base"), a("moto", { tipo: "moto" }), a("caro", { preco: 150000 }), a("velho", { ano: 2010 }), a("longe", { preco: 85000, ano: 2018 }), a("perto", { preco: 71000 })]);
    expect(r.map((x) => x.item.id)).toEqual(["perto", "longe"]);
    expect(r[0].motivo).toContain("mesmo ano");
  });
  it("sem escolha não sugere nada", () => expect(parecidos([], [a("x")])).toEqual([]));
});
describe("ficha com milhar", () => {
  it("1.000 litros continua mil", () => expect(lerFicha({ porta_malas_l: "1.000", consumo_cidade: "12,5" })).toEqual({ porta_malas_l: 1000, consumo_cidade: 12.5 }));
});

describe("dicas do anúncio", () => {
  const bom = { id: "a", nome: "x", status: "ativo", preco: 50000, fipe_valor: 50000, descricao: 200, total_fotos: 8, visitas: 30, pessoas: 20, fotos: 10, whatsapp: 3, tempo: 40, contatos: 2 };
  it("anúncio em ordem não gera dica", () => expect(dicas(bom)).toEqual([]));
  it("aponta o que melhorar", () => {
    const d = dicas({ ...bom, total_fotos: 1, descricao: 0, preco: 60000, contatos: 0, whatsapp: 0, fotos: 0 });
    expect(d).toHaveLength(5);
    expect(d.join(" ")).toContain("20% acima da FIPE");
  });
  it("vendido não recebe dica", () => expect(dicas({ ...bom, status: "vendido", total_fotos: 0 })).toEqual([]));
  it("tempo legível", () => expect([duracao(45), duracao(125)]).toEqual(["45 s", "2 min 5 s"]));
});

import { abaixoFipe } from "../src/lib/preco";
describe("adesivo abaixo da FIPE", () => {
  it("só aparece com FIPE consultada e desconto real de pelo menos 1%", () => {
    expect(abaixoFipe({ preco: 52990, fipe_valor: 58000 })).toBe(9);
    expect(abaixoFipe({ preco: 58000, fipe_valor: 58000 })).toBeNull();
    expect(abaixoFipe({ preco: 60000, fipe_valor: 58000 })).toBeNull();
    expect(abaixoFipe({ preco: 52990, fipe_valor: null })).toBeNull();
    expect(abaixoFipe({ preco: 57900, fipe_valor: 58000 })).toBeNull();
  });
});

import { ordenarRelevancia, pontuar, pontosTaBonito, TETO_TA_BONITO } from "../src/lib/relevancia";
describe("relevância da vitrine", () => {
  const base = { id: "1", marca: "Chevrolet", modelo: "Onix", versao: "LT", ano: 2022, km: 40000, preco: 70000, cidade: "Ceilândia", cambio: "manual", descricao: "x".repeat(90), ficha: { cor: "Prata", itens: ["Ar-condicionado"] }, fipe_valor: 75000, publicado_em: ha(1), visualizacoes: 50, vendedor_id: "v1", vendedores: { tipo: "loja", status: "aprovado", slug: "loja" }, fotos_anuncio: Array(8).fill({}) };
  it("anúncio completo e abaixo da FIPE vence anúncio velho e pelado", () => {
    const velho = { ...base, id: "2", publicado_em: ha(100), fotos_anuncio: [], descricao: "", ficha: {}, fipe_valor: null };
    expect(pontuar(base, { agora }).nota).toBeGreaterThan(pontuar(velho, { agora }).nota + 30);
    expect(pontuar(base, { agora }).motivos.join(" ")).toContain("abaixo da FIPE");
  });
  it("preço irreal não premia e sem FIPE é neutro", () => {
    const irreal = pontuar({ ...base, preco: 30000 }, { agora });
    const justo = pontuar(base, { agora });
    const semFipe = pontuar({ ...base, fipe_valor: null }, { agora });
    expect(irreal.nota).toBeLessThan(justo.nota);
    expect(irreal.motivos.join(" ")).toContain("confira");
    expect(semFipe.nota).toBeGreaterThan(irreal.nota);
  });
  it("duplicado do mesmo vendedor cai e distância conta", () => {
    const dup = { ...base, id: "3" };
    const ordem = ordenarRelevancia([base, dup], { agora });
    expect(ordem[1].relevancia.nota).toBeLessThanOrEqual(ordem[0].relevancia.nota - 20);
    expect(pontuar({ ...base, distancia: 4 }, { agora, perto: true }).nota)
      .toBeGreaterThan(pontuar({ ...base, distancia: 60 }, { agora, perto: true }).nota);
  });
});

describe("tá bonito 👌🏼 no ranking", () => {
  const base = { id: "1", marca: "Chevrolet", modelo: "Onix", versao: "LT", ano: 2022, km: 40000, preco: 70000, cidade: "Ceilândia", cambio: "manual", descricao: "x".repeat(90), ficha: { cor: "Prata", itens: ["Ar-condicionado"] }, fipe_valor: 75000, publicado_em: ha(1), visualizacoes: 50, vendedor_id: "v1", vendedores: { tipo: "loja", status: "aprovado", slug: "loja" }, fotos_anuncio: Array(8).fill({}) };
  it("curva com teto: primeiros valem mais e nunca passa de 8", () => {
    expect(pontosTaBonito(0)).toBe(0);
    expect(pontosTaBonito(-5)).toBe(0);
    expect(pontosTaBonito(Number.NaN)).toBe(0);
    expect(pontosTaBonito(10)).toBeGreaterThan(2);
    expect(pontosTaBonito(25)).toBeGreaterThan(pontosTaBonito(10));
    expect(pontosTaBonito(100000)).toBeLessThanOrEqual(TETO_TA_BONITO);
    // decaimento: peso de like velho (meia-vida 30d) vale menos que like novo
    expect(pontosTaBonito(100 * 0.5)).toBeLessThan(pontosTaBonito(100));
  });
  it("sobe no ranking com motivo, mas não premia sem foto nem preço suspeito", () => {
    const sem = pontuar(base, { agora });
    const com = pontuar({ ...base, ta_bonito: 128, ta_bonito_peso: 90 }, { agora });
    expect(com.nota).toBeGreaterThan(sem.nota);
    expect(com.nota - sem.nota).toBeLessThanOrEqual(TETO_TA_BONITO);
    expect(com.motivos.join(" ")).toContain("128 tá bonito");
    const semFoto = pontuar({ ...base, fotos_anuncio: [], ta_bonito: 500, ta_bonito_peso: 500 }, { agora });
    const semFotoSemLike = pontuar({ ...base, fotos_anuncio: [] }, { agora });
    expect(semFoto.nota).toBe(semFotoSemLike.nota);
    const suspeito = pontuar({ ...base, preco: 30000, ta_bonito: 500, ta_bonito_peso: 500 }, { agora });
    const suspeitoSemLike = pontuar({ ...base, preco: 30000 }, { agora });
    expect(suspeito.nota).toBe(suspeitoSemLike.nota);
  });
});

import { avaliar, chatPendente } from "../src/lib/cerebro";
describe("cérebro: intenção, risco e matching", () => {
  it("lead novo sem resposta nunca é quente, mesmo com orçamento e pagamento", () => {
    const av = avaliar(c({ orcamento: 80000, pagamento: "financiado", criado_em: ha(10), etapa_desde: ha(10) }), ctx);
    expect(av.temperatura).not.toBe("quente");
    expect(av.motivos.some((m) => m.pontos < 0)).toBe(true);
  });
  it("proposta parada esfria e gera risco; resposta recente esquenta", () => {
    const parada = avaliar(c({ etapa: "proposta", orcamento: 80000, pagamento: "avista", ultima_recebida_em: ha(30), criado_em: ha(40) }), ctx);
    expect(parada.temperatura).toBe("frio");
    const viva = avaliar(c({ etapa: "proposta", orcamento: 80000, ultima_recebida_em: ha(0) }), ctx);
    expect(viva.temperatura).toBe("quente");
    const esfriando = sugerir(c({ etapa: "proposta", orcamento: 80000, ultima_recebida_em: ha(3) }), ctx);
    expect(esfriando?.risco).toContain("esfriando");
  });
  it("anotação não conta como contato e chat lido não é pendente", () => {
    expect(ultimoContato([{ tipo: "anotacao", criado_em: ha(0) }], [])).toBeUndefined();
    expect(chatPendente([{ ultima_de_vendedor: false, ultima_em: ha(1), lida_vendedor_em: ha(0) }])).toBe(false);
    expect(chatPendente([{ ultima_de_vendedor: false, ultima_em: ha(0), lida_vendedor_em: ha(1) }])).toBe(true);
  });
  it("visita passada pede desfecho e cliente aberto nunca fica invisível", () => {
    const s = sugerir(c({ etapa: "visita", ultima_recebida_em: ha(3), ultima_enviada_em: ha(2) }), { ...ctx, visitas: [{ status: "confirmada", quando: ha(1) }] });
    expect(s?.acao).toContain("desfecho");
    expect(sugerir(c({ etapa: "conversando", ultima_recebida_em: ha(0) }), ctx)).not.toBeNull();
  });
  it("matching não sugere o mais caro nem moto para quem procura carro", () => {
    const estoque = [
      { id: "caro", marca: "Toyota", modelo: "Corolla", ano: 2024, preco: 79000, tipo: "carro" },
      { id: "moto", marca: "Honda", modelo: "CG", ano: 2024, preco: 20000, tipo: "moto" },
      { id: "onix", marca: "Chevrolet", modelo: "Onix", ano: 2021, preco: 68000, tipo: "carro" },
    ];
    const r = combinam({ ...c({ orcamento: 80000 }), tipo: "carro" }, estoque);
    expect(r.map((a) => a.id)).toEqual(["onix"]);
    expect(r[0].motivos.join(" ")).toContain("mesmo modelo");
  });
});

import { qualidade } from "../src/lib/qualidade";
import { sinais } from "../src/lib/sinais";
describe("qualidade e sinais do anúncio", () => {
  const completo = { tipo: "carro", preco: 70000, ano: 2022, km: 40000, versao: "LT", cidade: "Gama", cambio: "manual", combustivel: "flex", descricao: "Único dono, revisões em concessionária, IPVA pago, pneus novos e chave reserva. ".repeat(2), ficha: { cor: "Prata", carroceria: "Hatch", itens: ["Ar-condicionado", "Freios ABS"], extras: ["IPVA pago", "Único dono"] }, fipe_valor: 75000, total_fotos: 10 };
  it("anúncio completo é excelente e pelado é incompleto com ação", () => {
    expect(qualidade(completo).faixa).toBe("excelente");
    const pelado = qualidade({ ...completo, total_fotos: 1, descricao: "", ficha: {}, fipe_valor: null, versao: "" });
    expect(pelado.faixa).toBe("incompleto");
    expect(pelado.acoes[0]).toContain("fotos");
  });
  it("sinal de preço irreal, duplicado e texto de pressão só ordena fila", () => {
    const a = { id: "1", vendedor_id: "v", marca: "Chevrolet", modelo: "Onix", ano: 2022, km: 40000, preco: 30000, fipe_valor: 75000, descricao: "Urgente, pague o sinal no Pix", fotos: [{ hash: "h1" }] };
    const dup = { ...a, id: "2" };
    const lista = sinais(a, [a, dup], agora).map((x) => x.texto).join(" ");
    expect(lista).toContain("abaixo da FIPE");
    expect(lista).toContain("duplicado");
    expect(lista).toContain("Pix");
    expect(sinais({ ...completo, id: "9", vendedor_id: "x", marca: "Chevrolet", modelo: "Onix", descricao: "Carro revisado" }, [], agora)).toEqual([]);
  });
  it("dica de poucas visitas respeita o período e ficha recusa fracionário", () => {
    const bom = { id: "a", nome: "x", status: "ativo", preco: 50000, fipe_valor: 50000, descricao: 200, total_fotos: 8, visitas: 2, pessoas: 2, fotos: 1, whatsapp: 1, tempo: 40, contatos: 1 };
    expect(dicas(bom, 1).join(" ")).not.toContain("Poucas visitas");
    expect(dicas(bom, 30).join(" ")).toContain("Poucas visitas");
    expect(lerFicha({ portas: 2.5, final_placa: 3.7 })).toEqual({});
  });
});

import { fipeConfere } from "../src/lib/preco";
describe("FIPE do mesmo veículo", () => {
  it("aceita marca/modelo do anúncio e recusa outro modelo", () => {
    expect(fipeConfere("Volkswagen", "Gol", "VW - VolksWagen Gol 1.0 Total Flex")).toBe(true);
    expect(fipeConfere("Chevrolet", "Onix", "GM - Chevrolet Onix Hatch LT")).toBe(true);
    expect(fipeConfere("Chevrolet", "Onix", "Toyota Corolla GLi")).toBe(false);
    expect(fipeConfere("Toyota", "Corolla", "GM - Chevrolet Onix Hatch")).toBe(false);
    // formato real da consulta: campos Marca e Modelo juntados pela ação
    expect(fipeConfere("Volkswagen", "Polo", "VW - VolksWagen Polo 1.0 Flex 12V 5p")).toBe(true);
    expect(fipeConfere("Chevrolet", "Onix", "GM - Chevrolet ONIX  Lollapalooza 1.0 F.Power 5p Mec.")).toBe(true);
    expect(fipeConfere("Fiat", "Uno", "Fiat UNO ATTRACTI. Celeb.1.4 EVO F.Flex 8V 2p")).toBe(true);
  });
});
