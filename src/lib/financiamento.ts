/** Parcela fixa (Tabela Price). Taxa ao mês em %. */
export function parcela(valor: number, taxaMes: number, meses: number) {
  if (!(valor > 0) || !(meses > 0)) return 0;
  const i = taxaMes / 100;
  return i > 0 ? (valor * i) / (1 - (1 + i) ** -meses) : valor / meses;
}
export const PRAZOS = [12, 24, 36, 48, 60];

export function simularCompra(preco: number, entrada: number, taxaMes: number) {
  const financiado = Math.max(preco - Math.max(entrada, 0), 0);
  return { financiado, prazos: PRAZOS.map((n) => ({ meses: n, parcela: parcela(financiado, taxaMes, n), total: parcela(financiado, taxaMes, n) * n, totalComEntrada: Math.max(entrada, 0) + parcela(financiado, taxaMes, n) * n })) };
}

/** Refinanciamento: o banco empresta uma parte do valor do carro; o que ainda se deve é quitado primeiro. */
export function simularRefinanciamento(valorCarro: number, percentual: number, saldoDevedor: number, taxaMes: number) {
  const credito = Math.max(valorCarro, 0) * (Math.min(Math.max(percentual, 0), 90) / 100);
  const liberado = Math.max(credito - Math.max(saldoDevedor, 0), 0);
  // sem sobra não há operação a mostrar
  const base = liberado > 0 ? credito : 0;
  return { credito, liberado, prazos: PRAZOS.map((n) => ({ meses: n, parcela: parcela(base, taxaMes, n), total: parcela(base, taxaMes, n) * n, totalComEntrada: parcela(base, taxaMes, n) * n })) };
}
