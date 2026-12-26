export type TipoMascara = "dinheiro" | "milhar" | "telefone" | "documento" | "ano";

const d = (v: string) => v.replace(/\D/g, "");
const milhar = (v: string) => (v ? Number(v).toLocaleString("pt-BR") : "");

/** Formata o que está sendo digitado. O servidor continua aceitando o texto formatado. */
export function mascarar(tipo: TipoMascara, bruto: string): string {
  // colado com centavos ("68.900,00"): fica só a parte inteira
  if (tipo === "dinheiro") {
    const n = milhar(d(bruto.split(",")[0]).slice(0, 8));
    return n && `R$ ${n}`;
  }
  if (tipo === "milhar") return milhar(d(bruto.split(",")[0]).slice(0, 7));
  if (tipo === "ano") return d(bruto).slice(0, 4);
  if (tipo === "telefone") {
    let n = d(bruto);
    if (n.length > 11 && n.startsWith("55")) n = n.slice(2);
    n = n.slice(0, 11);
    if (n.length < 3) return n;
    const resto = n.slice(2), corte = resto.length > 8 ? 5 : 4;
    return `(${n.slice(0, 2)}) ${resto.length > corte ? `${resto.slice(0, corte)}-${resto.slice(corte)}` : resto}`;
  }
  const n = d(bruto).slice(0, 14);
  if (n.length <= 11) return n.replace(/^(\d{3})(\d)/, "$1.$2").replace(/^(\d{3})\.(\d{3})(\d)/, "$1.$2.$3").replace(/\.(\d{3})(\d{1,2})$/, ".$1-$2");
  return n.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{0,2})$/, "$1.$2.$3/$4-$5").replace(/-$/, "");
}

/** Valor que veio do banco (68900 ou "68900.00") sem virar 6.890.000. */
export const valorInicial = (tipo: TipoMascara, v: unknown) => {
  if (v == null || v === "") return "";
  const s = String(v);
  return mascarar(tipo, /^\d+(\.\d+)?$/.test(s) && (tipo === "dinheiro" || tipo === "milhar") ? String(Math.round(Number(s))) : s);
};
