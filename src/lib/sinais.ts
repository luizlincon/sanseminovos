/** Sinais de risco para a FILA HUMANA de moderação. Nenhum sinal esconde anúncio sozinho. */
export type AnuncioSinal = {
  id: string; vendedor_id?: string; marca: string; modelo: string; ano: number; km: number;
  preco: number | string; fipe_valor?: number | null; descricao?: string | null; status?: string;
  fotos?: { path?: string; hash?: string }[]; vendedor_criado_em?: string | null; anuncios_vendedor?: number;
  denuncias_abertas?: number;
};
export type Sinal = { texto: string; peso: number };
const norm = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export function sinais(a: AnuncioSinal, todos: AnuncioSinal[] = [], agora = Date.now()): Sinal[] {
  const out: Sinal[] = [];
  const preco = Number(a.preco), fipe = Number(a.fipe_valor ?? 0);
  if (fipe > 0 && preco < fipe * 0.6) out.push({ texto: `preço ${Math.round((1 - preco / fipe) * 100)}% abaixo da FIPE`, peso: 40 });
  else if (fipe > 0 && preco < fipe * 0.75) out.push({ texto: `preço ${Math.round((1 - preco / fipe) * 100)}% abaixo da FIPE`, peso: 20 });

  const pares = todos.filter((x) => x.id !== a.id && norm(x.marca) === norm(a.marca) && norm(x.modelo) === norm(a.modelo) && Math.abs(x.ano - a.ano) <= 1);
  if (pares.length >= 5) {
    const precos = pares.map((x) => Number(x.preco)).sort((x, y) => x - y);
    const mediana = precos[Math.floor(precos.length / 2)];
    if (mediana > 0 && preco < mediana * 0.7) out.push({ texto: `preço ${Math.round((1 - preco / mediana) * 100)}% abaixo de ${pares.length} anúncios parecidos`, peso: 30 });
  }
  const duplicado = todos.some((x) => x.id !== a.id && x.vendedor_id && x.vendedor_id === a.vendedor_id
    && norm(x.marca) === norm(a.marca) && norm(x.modelo) === norm(a.modelo) && x.ano === a.ano
    && Math.abs(x.km - a.km) <= Math.max(1000, a.km * 0.05) && Math.abs(Number(x.preco) - preco) <= preco * 0.05);
  if (duplicado) out.push({ texto: "duplicado do mesmo vendedor (mesmo veículo, km e preço)", peso: 25 });

  const hashes = new Set((a.fotos ?? []).map((f) => f.hash).filter(Boolean));
  if (hashes.size && todos.some((x) => x.id !== a.id && (x.fotos ?? []).some((f) => f.hash && hashes.has(f.hash))))
    out.push({ texto: "foto repetida em outro anúncio", peso: 35 });

  const desc = norm(a.descricao ?? "");
  if (/(?:\+?55\s*)?(?:\(?\d{2}\)?\s*)?9?\d{4}[- ]?\d{4}/.test(a.descricao ?? "") || /https?:|www\.|\.com\.br/.test(desc))
    out.push({ texto: "telefone ou link dentro da descrição", peso: 15 });
  if (/\b(pix|sinal|urgente|ultima unidade|so hoje)\b/.test(desc))
    out.push({ texto: "texto com pressão para pagar (Pix/sinal/urgente)", peso: 15 });

  if (a.vendedor_criado_em && agora - Date.parse(a.vendedor_criado_em) < 7 * 86_400_000 && (a.anuncios_vendedor ?? 0) >= 10)
    out.push({ texto: `conta nova com ${a.anuncios_vendedor} anúncios`, peso: 20 });
  if ((a.denuncias_abertas ?? 0) >= 2) out.push({ texto: `${a.denuncias_abertas} denúncias abertas`, peso: 10 * Math.min(4, a.denuncias_abertas ?? 0) });
  const idade = Math.max(0, new Date(agora).getFullYear() - a.ano);
  if (idade >= 3 && a.km < idade * 1500) out.push({ texto: `km muito baixa para o ano (${a.km.toLocaleString("pt-BR")} km em ${idade} anos)`, peso: 10 });
  return out.sort((x, y) => y.peso - x.peso);
}
export const risco = (a: AnuncioSinal, todos: AnuncioSinal[] = [], agora = Date.now()) =>
  sinais(a, todos, agora).reduce((s, x) => s + x.peso, 0);
