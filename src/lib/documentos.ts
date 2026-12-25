export const digitos = (s: string) => s.replace(/\D/g, "");
function dv(base: string, pesos: number[]) {
  const r = pesos.reduce((s, p, i) => s + Number(base[i]) * p, 0) % 11;
  return r < 2 ? 0 : 11 - r;
}
export function cpfValido(v: string) {
  const c = digitos(v);
  if (c.length !== 11 || /^(\d)\1+$/.test(c)) return false;
  return dv(c, [10, 9, 8, 7, 6, 5, 4, 3, 2]) === +c[9] && dv(c, [11, 10, 9, 8, 7, 6, 5, 4, 3, 2]) === +c[10];
}
export function cnpjValido(v: string) {
  const c = digitos(v);
  if (c.length !== 14 || /^(\d)\1+$/.test(c)) return false;
  const p = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
  return dv(c, p.slice(1)) === +c[12] && dv(c, p) === +c[13];
}
