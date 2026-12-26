/** Percentual abaixo da FIPE, só quando há valor consultado e a conta sustenta. */
export const abaixoFipe = (a: { preco: number; fipe_valor?: number | null }) => {
  const fipe = Number(a.fipe_valor ?? 0);
  if (!fipe || Number(a.preco) >= fipe) return null;
  const pct = Math.round((1 - Number(a.preco) / fipe) * 100);
  return pct >= 1 ? pct : null;
};

const norm = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const ALIASES_MARCA: Record<string, string[]> = {
  volkswagen: ["volkswagen", "vw"], chevrolet: ["chevrolet", "gm"], fiat: ["fiat"], ford: ["ford"],
  toyota: ["toyota"], honda: ["honda"], hyundai: ["hyundai"], jeep: ["jeep"], renault: ["renault"],
  nissan: ["nissan"], peugeot: ["peugeot"], citroen: ["citroen"], mitsubishi: ["mitsubishi", "mmc"],
};
/** A FIPE escolhida precisa ser do mesmo veículo do anúncio (marca e modelo-base). */
export function fipeConfere(marca: string, modelo: string, modeloFipe: string): boolean {
  const alvo = norm(modeloFipe);
  const marcaNorm = norm(marca).trim();
  const marcasAceitas = ALIASES_MARCA[marcaNorm] ?? [marcaNorm.split(/\s+/)[0]];
  const modeloBase = norm(modelo).split(/[^a-z0-9]+/).filter(Boolean)[0] ?? "";
  const tokens = alvo.split(/[^a-z0-9]+/).filter(Boolean);
  return !!modeloBase && tokens.includes(modeloBase) && marcasAceitas.some((m) => m && tokens.includes(m));
}
