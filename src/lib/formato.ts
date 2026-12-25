const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });
export const dinheiro = (n: number | string | null) => (n == null ? "—" : brl.format(Number(n)));
export const km = (n: number) => `${n.toLocaleString("pt-BR")} km`;
const TZ = "America/Sao_Paulo";
export const dataHora = (s: string) => new Date(s).toLocaleString("pt-BR", { timeZone: TZ, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
export const data = (s: string) => new Date(s).toLocaleDateString("pt-BR", { timeZone: TZ });
export const fone = (t: string) => t.replace(/^55(\d{2})(\d{4,5})(\d{4})$/, "($1) $2-$3");
/** Valor de <input type="datetime-local"> é horário de Brasília (sem horário de verão). */
export const deLocal = (v: string) => new Date(`${v}:00-03:00`).toISOString();
export const paraLocal = (s: string) => new Date(new Date(s).getTime() - 3 * 3600_000).toISOString().slice(0, 16);
export const fotoUrl = (path: string) => `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/fotos/${path}`;
/** Miniatura usada nas listas. */
export const miniUrl = (path: string) => fotoUrl(path.replace(/\.webp$/, "_m.webp"));
export const waLink = (tel: string, texto: string) => `https://wa.me/${tel}?text=${encodeURIComponent(texto)}`;
