/** Percentual abaixo da FIPE, só quando há valor consultado e a conta sustenta. */
export const abaixoFipe = (a: { preco: number; fipe_valor?: number | null }) => {
  const fipe = Number(a.fipe_valor ?? 0);
  if (!fipe || Number(a.preco) >= fipe) return null;
  const pct = Math.round((1 - Number(a.preco) / fipe) * 100);
  return pct >= 1 ? pct : null;
};
