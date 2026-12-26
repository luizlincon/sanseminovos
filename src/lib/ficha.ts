import { z } from "zod";
import { numeroBR } from "./numero";

export const ITENS = ["Ar-condicionado", "Direção assistida", "Airbags", "Freios ABS", "Controle de estabilidade", "Câmera de ré", "Central multimídia", "Bancos de couro", "Chave reserva", "Manual do proprietário"];

const num = (min: number, max: number) => z.preprocess((v) => (v === "" || v == null ? undefined : typeof v === "string" ? (numeroBR(v) ?? NaN) : v), z.number().min(min).max(max).optional()).catch(undefined);
// .catch em cada campo: um valor estranho some sozinho sem derrubar a página
export const fichaSchema = z.object({
  motor: z.string().trim().max(40).optional().catch(undefined),
  potencia_cv: num(1, 2000),
  consumo_cidade: num(1, 99),
  consumo_estrada: num(1, 99),
  porta_malas_l: num(0, 3000),
  cilindrada: num(40, 3000),
  portas: num(2, 6),
  itens: z.array(z.string()).transform((l) => l.filter((i) => ITENS.includes(i))).optional().catch(undefined),
});
export type Ficha = z.infer<typeof fichaSchema>;
export const lerFicha = (v: unknown): Ficha => fichaSchema.safeParse(v ?? {}).data ?? {};
