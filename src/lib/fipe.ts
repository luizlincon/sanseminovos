import "server-only";

// Serviço público e gratuito, não oficial. O endereço pode ser trocado por variável de ambiente.
const BASE = process.env.FIPE_API_URL || "https://parallelum.com.br/fipe/api/v1";
export type Opcao = { codigo: string; nome: string };

async function ler<T>(caminho: string): Promise<T> {
  const r = await fetch(`${BASE}${caminho}`, { signal: AbortSignal.timeout(8000), next: { revalidate: 86_400 } });
  if (!r.ok) throw new Error("FIPE indisponível");
  return r.json() as Promise<T>;
}
const raiz = (tipo: string) => `/${tipo === "moto" ? "motos" : "carros"}/marcas`;
const opcoes = (l: { codigo: string | number; nome: string }[]) => l.map((o) => ({ codigo: String(o.codigo), nome: o.nome }));
const inteiro = (v: string) => {
  if (!/^\d{1,7}$/.test(v)) throw new Error("Código inválido");
  return v;
};
const anoCod = (v: string) => {
  if (!/^\d{4,5}-\d$/.test(v)) throw new Error("Código inválido");
  return v;
};

export const marcas = async (tipo: string) => opcoes(await ler(raiz(tipo)));
export const modelos = async (tipo: string, marca: string) => opcoes((await ler<{ modelos: { codigo: number; nome: string }[] }>(`${raiz(tipo)}/${inteiro(marca)}/modelos`)).modelos);
export const anos = async (tipo: string, marca: string, modelo: string) => opcoes(await ler(`${raiz(tipo)}/${inteiro(marca)}/modelos/${inteiro(modelo)}/anos`));
export async function valor(tipo: string, marca: string, modelo: string, ano: string) {
  const r = await ler<{ Valor: string; Marca: string; Modelo: string; CodigoFipe: string; MesReferencia: string; AnoModelo: number }>(`${raiz(tipo)}/${inteiro(marca)}/modelos/${inteiro(modelo)}/anos/${anoCod(ano)}`);
  const n = Number(r.Valor.replace(/[^\d,]/g, "").replace(",", "."));
  if (!n) throw new Error("FIPE sem valor");
  return { valor: n, marca: r.Marca, modelo: r.Modelo, codigo: r.CodigoFipe, mes: r.MesReferencia.trim(), ano: r.AnoModelo };
}
