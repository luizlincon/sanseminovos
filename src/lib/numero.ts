/** Lê valor digitado à brasileira ("98.500", "98.500,90", "98500.00") sem multiplicar por 100. */
export function numeroBR(v: string): number | null {
  let s = v.replace(/[^\d.,]/g, "");
  if (!s) return null;
  if (s.includes(",")) s = s.replace(/\./g, "").replace(",", ".");
  else if (!/^\d+\.\d{1,2}$/.test(s)) s = s.replace(/\./g, "");
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}
