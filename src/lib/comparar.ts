import { ITENS, type Ficha } from "./ficha";
import { dinheiro, km } from "./formato";

export type Comparavel = { preco: number | string; ano: number; km: number; cambio: string; combustivel: string; cidade: string; fipe_valor: number | string | null; fipe_mes: string | null; ficha: Ficha };
export type Linha = { nome: string; valores: string[]; melhores: boolean[] };

const SEM = "não informado";
const ROTULOS: Record<string, string> = { manual: "Manual", automatico: "Automático", flex: "Flex", gasolina: "Gasolina", etanol: "Etanol", diesel: "Diesel", eletrico: "Elétrico", hibrido: "Híbrido", gnv: "GNV" };

/** Marca vantagem só quando todos informaram o dado e ele difere. */
function linha(nome: string, brutos: (number | null | undefined)[], mostrar: (n: number, i: number) => string, sentido?: "menor" | "maior"): Linha {
  const completos = brutos.every((n) => n != null);
  const alvo = completos && sentido ? Math[sentido === "menor" ? "min" : "max"](...(brutos as number[])) : null;
  const difere = new Set(brutos).size > 1;
  return { nome, valores: brutos.map((n, i) => (n == null ? SEM : mostrar(n, i))), melhores: brutos.map((n) => difere && alvo != null && n === alvo) };
}
const texto = (nome: string, v: (string | null | undefined)[]): Linha => ({ nome, valores: v.map((x) => x || SEM), melhores: v.map(() => false) });
const diferenca = (a: Comparavel) => (a.fipe_valor ? (Number(a.preco) / Number(a.fipe_valor) - 1) * 100 : null);

export function comparar(v: Comparavel[]): Linha[] {
  const f = v.map((a) => a.ficha);
  const linhas = [
    linha("Preço", v.map((a) => Number(a.preco)), (n) => dinheiro(n), "menor"),
    linha("Tabela FIPE", v.map((a) => (a.fipe_valor == null ? null : Number(a.fipe_valor))), (n, i) => `${dinheiro(n)} (${v[i].fipe_mes})`),
    linha("Preço em relação à FIPE", v.map(diferenca), (n) => (Math.abs(n) < 0.05 ? "igual" : `${Math.abs(n).toFixed(1).replace(".", ",")}% ${n < 0 ? "abaixo" : "acima"}`), "menor"),
    linha("Ano", v.map((a) => a.ano), String, "maior"),
    linha("Quilometragem", v.map((a) => a.km), (n) => km(n), "menor"),
    texto("Câmbio", v.map((a) => ROTULOS[a.cambio] ?? a.cambio)),
    texto("Combustível", v.map((a) => ROTULOS[a.combustivel] ?? a.combustivel)),
    texto("Motor", f.map((x) => x.motor)),
    linha("Potência", f.map((x) => x.potencia_cv), (n) => `${n} cv`, "maior"),
    linha("Cilindrada", f.map((x) => x.cilindrada), (n) => `${n} cc`),
    linha("Consumo na cidade", f.map((x) => x.consumo_cidade), (n) => `${String(n).replace(".", ",")} km/l`, "maior"),
    linha("Consumo na estrada", f.map((x) => x.consumo_estrada), (n) => `${String(n).replace(".", ",")} km/l`, "maior"),
    linha("Porta-malas", f.map((x) => x.porta_malas_l), (n) => `${n} L`, "maior"),
    linha("Portas", f.map((x) => x.portas), String),
    texto("Cidade", v.map((a) => a.cidade)),
  ];
  for (const item of ITENS) {
    const tem = f.map((x) => !!x.itens?.includes(item));
    if (tem.some(Boolean)) linhas.push({ nome: item, valores: tem.map((t) => (t ? "Sim" : SEM)), melhores: tem.map((t) => t && !tem.every(Boolean)) });
  }
  return linhas.filter((l) => l.valores.some((x) => x !== SEM));
}
