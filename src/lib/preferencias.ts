import { z } from "zod";
import { numeroBR } from "./numero";

export const COOKIE = "procuro";
const valor = z.preprocess((v) => (typeof v === "string" ? (numeroBR(v) ?? undefined) : v), z.number().positive().max(99_999_999).optional()).catch(undefined);
export const prefSchema = z.object({
  tipo: z.enum(["carro", "moto"]),
  preco_min: valor,
  preco_max: valor,
  ano_min: z.coerce.number().int().min(1950).max(2100).optional().catch(undefined),
  cambio: z.enum(["Manual", "Automático"]).optional().catch(undefined),
  marcas: z.array(z.string().max(40)).max(10).optional().catch(undefined),
});
export type Preferencias = z.infer<typeof prefSchema>;
export function lerPref(cookie: string | undefined): Preferencias | null {
  try {
    return prefSchema.safeParse(JSON.parse(cookie ?? "")).data ?? null;
  } catch {
    return null;
  }
}
type Item = { tipo: string; preco: number | string; ano: number; marca: string; cambio: string };

/** Só o mesmo tipo e até 10% acima do orçamento; marca, ano e câmbio sobem na lista. */
export function paraVoce<T extends Item>(p: Preferencias, itens: T[], max = 6): T[] {
  return itens
    .filter((a) => a.tipo === p.tipo && (!p.preco_max || Number(a.preco) <= p.preco_max * 1.1) && (!p.preco_min || Number(a.preco) >= p.preco_min * 0.9) && (!p.ano_min || a.ano >= p.ano_min))
    .map((a) => ({ a, nota: (p.marcas?.includes(a.marca) ? 4 : 0) + (p.cambio === a.cambio ? 2 : 0) + (p.preco_max && Number(a.preco) <= p.preco_max ? 1 : 0) }))
    .sort((x, y) => y.nota - x.nota)
    .slice(0, max)
    .map((x) => x.a);
}
