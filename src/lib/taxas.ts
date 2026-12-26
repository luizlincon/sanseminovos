import "server-only";

// Dados abertos do Banco Central: taxas de juros praticadas por instituição.
const URL_BCB = process.env.BCB_TAXAS_URL || "https://olinda.bcb.gov.br/olinda/servico/taxaJuros/versao/v2/odata/TaxasJurosDiariaPorInicioPeriodo";
export type Taxa = { banco: string; mes: number; ano: number };
export type Taxas = { inicio: string; fim: string; bancos: Taxa[]; mediana: number };

let guardado: { t: Taxas; em: number } | null = null;
let buscando: Promise<Taxas | null> | null = null;

/** Responde com o que já tem e atualiza por trás; na primeira vez espera no máximo 2,5 s. */
export async function taxasVeiculos(espera = 2500): Promise<Taxas | null> {
  if (!guardado || Date.now() - guardado.em > 6 * 3600_000) {
    buscando ??= consultar().then((t) => { if (t) guardado = { t, em: Date.now() }; return t; }).finally(() => { buscando = null; });
  }
  if (guardado) return guardado.t;
  return Promise.race([buscando!, new Promise<null>((ok) => setTimeout(ok, espera, null))]);
}

async function consultar(): Promise<Taxas | null> {
  try {
    const filtro = "Modalidade eq 'Aquisição de veículos - Prefixado' and Segmento eq 'PESSOA FÍSICA'";
    const url = `${URL_BCB}?$top=200&$format=json&$orderby=${encodeURIComponent("InicioPeriodo desc")}&$filter=${encodeURIComponent(filtro)}`;
    const r = await fetch(url, { signal: AbortSignal.timeout(30_000), next: { revalidate: 43_200 } });
    if (!r.ok) return null;
    const { value } = (await r.json()) as { value: { InicioPeriodo: string; FimPeriodo: string; InstituicaoFinanceira: string; TaxaJurosAoMes: number; TaxaJurosAoAno: number }[] };
    const ultimo = value[0]?.InicioPeriodo;
    const bancos = value.filter((v) => v.InicioPeriodo === ultimo && v.TaxaJurosAoMes > 0)
      .map((v) => ({ banco: v.InstituicaoFinanceira, mes: v.TaxaJurosAoMes, ano: v.TaxaJurosAoAno }))
      .sort((a, b) => a.mes - b.mes);
    if (!bancos.length) return null;
    return { inicio: ultimo, fim: value[0].FimPeriodo, bancos, mediana: bancos[Math.floor(bancos.length / 2)].mes };
  } catch {
    return null;
  }
}
