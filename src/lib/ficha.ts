import { z } from "zod";
import { numeroBR } from "./numero";

export const ITENS = ["Airbags", "Alarme", "Ar-condicionado", "Bancos de couro", "Câmera de ré", "Central multimídia", "Conexão USB", "Controle automático de velocidade", "Controle de estabilidade", "Direção assistida", "Freios ABS", "Rodas de liga leve", "Sensor de ré", "Som", "Teto solar", "Trava elétrica", "Vidro elétrico"];
export const ITENS_MOTO = ["Alarme", "Baú", "Conexão USB", "Freios ABS", "Freio a disco", "Partida elétrica", "Painel digital", "Rodas de liga leve"];
export const EXTRAS = ["IPVA pago", "Licenciado", "Único dono", "Chave reserva", "Manual do proprietário", "Revisões em concessionária", "Garantia de fábrica", "Aceita troca", "Quitado"];
export const CARROCERIAS = ["Hatch", "Sedã", "SUV", "Picape", "Minivan", "Perua", "Cupê", "Conversível", "Van/Utilitário"];
export const CORES = ["Branco", "Preto", "Prata", "Cinza", "Vermelho", "Azul", "Verde", "Amarelo", "Laranja", "Marrom", "Bege", "Dourado", "Vinho", "Outra"];
export const DIRECOES = ["Elétrica", "Hidráulica", "Eletro-hidráulica", "Mecânica"];

const inteiro = (min: number, max: number) => z.preprocess((v) => (v === "" || v == null ? undefined : typeof v === "string" ? (numeroBR(v) ?? NaN) : v), z.number().int().min(min).max(max).optional()).catch(undefined);
const num = (min: number, max: number) => z.preprocess((v) => (v === "" || v == null ? undefined : typeof v === "string" ? (numeroBR(v) ?? NaN) : v), z.number().min(min).max(max).optional()).catch(undefined);
const um = (lista: string[]) => z.preprocess((v) => (v === "" ? undefined : v), z.enum(lista as [string, ...string[]]).optional()).catch(undefined);
const varios = (lista: string[]) => z.array(z.string()).transform((l) => l.filter((i) => lista.includes(i))).optional().catch(undefined);
// .catch em cada campo: um valor estranho some sozinho sem derrubar a página
export const fichaSchema = z.object({
  motor: z.string().trim().max(40).optional().catch(undefined),
  potencia_cv: num(1, 2000),
  consumo_cidade: num(1, 99),
  consumo_estrada: num(1, 99),
  porta_malas_l: num(0, 3000),
  cilindrada: num(40, 3000),
  portas: inteiro(2, 6),
  carroceria: um(CARROCERIAS),
  cor: um(CORES),
  direcao: um(DIRECOES),
  final_placa: inteiro(0, 9),
  gnv: um(["Sim", "Não"]),
  itens: varios([...ITENS, ...ITENS_MOTO]),
  extras: varios(EXTRAS),
});
export type Ficha = z.infer<typeof fichaSchema>;
export const lerFicha = (v: unknown): Ficha => fichaSchema.safeParse(v ?? {}).data ?? {};
export const fichaDoFormulario = (f: FormData) => fichaSchema.parse({ ...Object.fromEntries(f), itens: f.getAll("itens").map(String), extras: f.getAll("extras").map(String) });
