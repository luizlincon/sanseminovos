import { dinheiro, km } from "./formato";

export type Base = { id: string; tipo: string; preco: number | string; ano: number; km: number; cambio?: string; combustivel?: string };

/**
 * Parecidos: mesmo tipo, preço até 30% de diferença e até 5 anos.
 * Nota de 0 a 100: preço 50, ano 20, quilometragem 15, câmbio 10, combustível 5. Marca não pesa.
 */
export function parecidos<T extends Base>(escolhidos: Base[], todos: T[], max = 6): { item: T; nota: number; motivo: string }[] {
  if (!escolhidos.length) return [];
  const media = (f: (a: Base) => number) => escolhidos.reduce((s, a) => s + f(a), 0) / escolhidos.length;
  const preco = media((a) => Number(a.preco)), ano = media((a) => a.ano), rodado = media((a) => a.km);
  const ref = escolhidos[0];
  const perto = (dif: number, limite: number) => Math.max(0, 1 - Math.abs(dif) / limite);
  return todos
    .filter((a) => a.tipo === ref.tipo && !escolhidos.some((e) => e.id === a.id))
    .filter((a) => Math.abs(Number(a.preco) - preco) <= preco * 0.3 && Math.abs(a.ano - ano) <= 5)
    .map((item) => {
      const dp = Number(item.preco) - preco, da = item.ano - Math.round(ano), dk = item.km - rodado;
      const nota = Math.round(50 * perto(dp, preco * 0.3) + 20 * perto(item.ano - ano, 5) + 15 * perto(dk, 100_000) + (item.cambio && item.cambio === ref.cambio ? 10 : 0) + (item.combustivel && item.combustivel === ref.combustivel ? 5 : 0));
      const motivo = [
        Math.abs(dp) < 500 ? "mesmo preço" : `${dinheiro(Math.abs(dp))} ${dp < 0 ? "a menos" : "a mais"}`,
        da === 0 ? "mesmo ano" : `${Math.abs(da)} ${Math.abs(da) === 1 ? "ano" : "anos"} ${da > 0 ? "mais novo" : "mais antigo"}`,
        Math.abs(dk) < 1000 ? "km parecida" : `${km(Math.round(Math.abs(dk)))} a ${dk < 0 ? "menos" : "mais"}`,
      ].join(" · ");
      return { item, nota, motivo };
    })
    .sort((x, y) => y.nota - x.nota || Number(x.item.preco) - Number(y.item.preco))
    .slice(0, max);
}
