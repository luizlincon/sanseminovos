import { describe, expect, it } from "vitest";
import { camposFaltando, combinam, sugerir, ultimoContato, type ClienteCerebro } from "../src/lib/cerebro";
import { cnpjValido, cpfValido } from "../src/lib/documentos";
import { numeroBR } from "../src/lib/numero";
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
