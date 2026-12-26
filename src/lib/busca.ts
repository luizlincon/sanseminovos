import "server-only";
import { distancia } from "./cidades";
import { numeroBR } from "./numero";
import { publico } from "./supabase/server";
import { ordenarRelevancia, type AnuncioRelevancia } from "./relevancia";

export type Filtros = Partial<Record<"q" | "tipo" | "marca" | "de" | "ate" | "anode" | "anoate" | "km" | "cidade" | "vendedor" | "ordem" | "perto" | "raio" | "pagina", string>>;
export const ORDENS: Record<string, string> = {
  "": "Mais relevantes", recentes: "Mais recentes", menor: "Menor preço", maior: "Maior preço", km: "Menor km", ano: "Ano mais novo", distancia: "Distância",
};
/** Janela honesta do ranking em memória: pontua os 480 mais recentes que casam os filtros. */
export const JANELA_RELEVANCIA = 480;
export const RAIOS = [5, 10, 25, 50, 100, 300];
export const RAIO_PADRAO = 50;
const POR_PAGINA = 24;
const n = (v?: string) => (v ? numeroBR(v) : null);
/** Remove caracteres que têm significado no filtro do PostgREST. */
export const limpar = (s: string) => s.replace(/[,()%*\\_:."']/g, " ").trim().slice(0, 60);

export const semAcento = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export async function buscar(f: Filtros, campos: string) {
  const sb = publico();
  const perto = f.perto?.split(",").map(Number);
  const de = perto?.length === 2 && perto.every(Number.isFinite) && Math.abs(perto[0]) <= 90 && Math.abs(perto[1]) <= 180 ? (perto as [number, number]) : null;
  const raio = RAIOS.includes(Number(f.raio)) ? Number(f.raio) : RAIO_PADRAO;
  const colunas = `${campos}, lat, lng, publicado_em, visualizacoes, vendedor_id, ta_bonito`;
  let q = (de
    ? sb.rpc("anuncios_perto", { p_lat: de[0], p_lng: de[1], p_raio: raio }, { count: "exact" }).select(colunas)
    : sb.from("anuncios").select(colunas, { count: "exact" })
  ).eq("status", "ativo");
  if (f.tipo === "carro" || f.tipo === "moto") q = q.eq("tipo", f.tipo);
  if (f.marca) q = q.eq("marca", f.marca);
  if (f.cidade) q = q.eq("cidade", f.cidade);
  if (f.vendedor === "loja" || f.vendedor === "autonomo") q = q.eq("vendedores.tipo", f.vendedor);
  if (n(f.de) != null) q = q.gte("preco", n(f.de)!);
  if (n(f.ate) != null) q = q.lte("preco", n(f.ate)!);
  if (n(f.anode) != null) q = q.gte("ano", n(f.anode)!);
  if (n(f.anoate) != null) q = q.lte("ano", n(f.anoate)!);
  if (n(f.km) != null) q = q.lte("km", n(f.km)!);
  const termos = limpar(f.q ?? "").split(/\s+/).filter(Boolean).slice(0, 5);
  for (const t of termos) {
    const { data: lojas } = await sb.from("vendedores").select("id").ilike("nome_publico", `%${t}%`).limit(20);
    const ors = [`busca.ilike.%${semAcento(t)}%`];
    if (lojas?.length) ors.push(`vendedor_id.in.(${lojas.map((l) => l.id).join(",")})`);
    q = q.or(ors.join(","));
  }
  const pagina = Math.min(Math.max(Math.floor(n(f.pagina) ?? 1), 1), 1000);
  const inicio = (pagina - 1) * POR_PAGINA;
  const porDistancia = f.ordem === "distancia" && !!de;
  const porRelevancia = !f.ordem || f.ordem === "relevancia";

  if (f.ordem === "menor") q = q.order("preco");
  else if (f.ordem === "maior") q = q.order("preco", { ascending: false });
  else if (f.ordem === "km") q = q.order("km");
  else if (f.ordem === "ano") q = q.order("ano", { ascending: false });
  else q = q.order("publicado_em", { ascending: false });
  q = q.order("id");
  // distância: ordena em memória (volume de uma cidade)
  const { data, count, error } = await (porDistancia ? q.limit(1000) : porRelevancia ? q.limit(JANELA_RELEVANCIA) : q.range(inicio, inicio + POR_PAGINA - 1));
  if (error && error.code !== "PGRST103") throw new Error("Falha na busca");
  let itens = ((data ?? []) as unknown as { id: string; lat: number; lng: number }[]).map((a) => ({
    ...a,
    // distância aproximada em km (graus * 111,2)
    distancia: de ? distancia(de, [a.lat, a.lng]) * 111.2 : undefined,
  }));
  let paginaReal = pagina;
  if (porDistancia) {
    const ordenados = itens.sort((a, b) => a.distancia! - b.distancia!);
    paginaReal = Math.min(pagina, Math.max(1, Math.ceil(ordenados.length / POR_PAGINA)));
    itens = ordenados.slice((paginaReal - 1) * POR_PAGINA, paginaReal * POR_PAGINA);
  }
  if (porRelevancia) {
    // peso do "tá bonito" com decaimento (migration 0012); sem peso, vale 0
    const { data: pesos } = await sb.rpc("ta_bonito_pesos", { p_ids: itens.map((a) => a.id) });
    const pesoPorId = new Map(((pesos ?? []) as { anuncio_id: string; peso: number }[]).map((x) => [x.anuncio_id, Number(x.peso)]));
    itens = itens.map((a) => ({ ...a, ta_bonito_peso: pesoPorId.get(a.id) ?? 0 })) as typeof itens;
    const ordenados = ordenarRelevancia(itens as unknown as AnuncioRelevancia[], { agora: Date.now(), perto: !!de, q: f.q });
    const ultimaPagina = Math.max(1, Math.ceil(ordenados.length / POR_PAGINA));
    paginaReal = Math.min(pagina, ultimaPagina);
    itens = ordenados.slice((paginaReal - 1) * POR_PAGINA, paginaReal * POR_PAGINA) as unknown as typeof itens;
  }
  const { data: m } = await sb.from("anuncios").select("marca").eq("status", "ativo").order("publicado_em", { ascending: false }).limit(1000);
  const marcas = [...new Set((m ?? []).map((x) => x.marca as string))].sort();
  const total = count ?? 0;
  const alcancavel = porRelevancia ? Math.min(total, JANELA_RELEVANCIA) : porDistancia ? Math.min(total, 1000) : total;
  return { itens, total, pagina: paginaReal, paginas: Math.ceil(alcancavel / POR_PAGINA), marcas, raio: de ? raio : null, janelaCortada: (porRelevancia && total > JANELA_RELEVANCIA) || (porDistancia && total > 1000) };
}
