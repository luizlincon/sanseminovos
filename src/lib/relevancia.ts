import { lerFicha } from "./ficha";

/**
 * Relevância da vitrine: regra aberta e explicável, ninguém paga para subir.
 * Nota 0–100 = frescor 25 + distância 20 + preço×FIPE 20 + qualidade 20
 * + confiança 10 + engajamento 5 + "tá bonito" até 8, menos penalidades.
 * "Tá bonito" 👌🏼 é destaque orgânico com teto: nunca atropela preço/FIPE,
 * distância ou frescor, não premia anúncio sem foto ou com preço suspeito e
 * o peso já vem com decaimento (meia-vida de 30 dias, conta nova pesa 0,3 —
 * ver migration 0012). Cada ponto tem motivo
 * em linguagem de comprador, exibível no card ("por que este carro está aqui").
 */
export type AnuncioRelevancia = {
  id: string; marca: string; modelo: string; versao?: string; ano: number; km: number;
  preco: number | string; cidade: string; cambio?: string; descricao?: string; ficha?: unknown;
  fipe_valor?: number | null; publicado_em?: string | null; visualizacoes?: number | null;
  vendedor_id?: string; distancia?: number; ta_bonito?: number | null; ta_bonito_peso?: number | null;
  vendedores?: { tipo?: string; status?: string; slug?: string } | null;
  fotos_anuncio?: unknown[] | null;
};
export type ContextoRelevancia = { agora: number; perto?: boolean; q?: string };
export type Pontuacao = { nota: number; motivos: string[] };

const norm = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
const clamp = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

/** Pontos do "tá bonito": curva com teto de 8 — os primeiros valem mais. */
export const TETO_TA_BONITO = 8;
export function pontosTaBonito(peso: number): number {
  if (!Number.isFinite(peso) || peso <= 0) return 0;
  return TETO_TA_BONITO * (1 - Math.exp(-peso / 25));
}

export function pontuar(a: AnuncioRelevancia, ctx: ContextoRelevancia): Pontuacao {
  const motivos: string[] = [];
  const idadeDias = a.publicado_em ? Math.max(0, (ctx.agora - Date.parse(a.publicado_em)) / 86_400_000) : 30;
  // Frescor com decaimento: metade a cada 7 dias, nunca um penhasco binário.
  let nota = 25 * Math.pow(0.5, idadeDias / 7);
  if (idadeDias < 1) motivos.push("publicado hoje");
  else if (idadeDias < 7) motivos.push(`publicado há ${Math.floor(idadeDias)} ${idadeDias < 2 ? "dia" : "dias"}`);

  if (ctx.perto && a.distancia != null) {
    nota += a.distancia <= 5 ? 20 : a.distancia <= 15 ? 14 : a.distancia <= 30 ? 8 : a.distancia <= 50 ? 4 : 0;
    if (a.distancia <= 30) motivos.push(`a ${Math.max(1, Math.round(a.distancia))} km de você`);
  }

  const fipe = Number(a.fipe_valor ?? 0), preco = Number(a.preco);
  if (fipe > 0 && preco > 0) {
    const razao = preco / fipe;
    if (razao < 0.65) {
      // Bom demais para ser verdade não é prêmio: é sinal para conferir.
      nota += 0; motivos.push("preço bem abaixo da FIPE: confira com cuidado");
    } else if (razao <= 0.98) {
      nota += 20; motivos.push(`${Math.round((1 - razao) * 100)}% abaixo da FIPE`);
    } else if (razao <= 1.05) nota += 14;
    else if (razao <= 1.15) nota += 8;
    else nota += 2;
    if (razao > 1.3) nota -= 10;
  } else nota += 8; // sem consulta FIPE é neutro, não punição

  const fotos = a.fotos_anuncio?.length ?? 0;
  nota += clamp(fotos, 0, 10) * 0.8;
  if (fotos >= 8) motivos.push(`${fotos} fotos`);
  if (!fotos) nota -= 20;
  const ficha = lerFicha(a.ficha);
  const camposFicha = [ficha.motor, ficha.potencia_cv, ficha.carroceria, ficha.cor, ficha.direcao, ficha.final_placa].filter((v) => v != null && v !== "").length
    + Math.min(4, (ficha.itens?.length ?? 0)) + Math.min(3, (ficha.extras?.length ?? 0));
  nota += clamp(camposFicha, 0, 13) * (7 / 13);
  if ((a.descricao?.trim().length ?? 0) >= 80) nota += 3;
  if (a.cambio && a.versao) nota += 2;

  if (a.vendedores?.status === "aprovado") {
    nota += a.vendedores.tipo === "loja" ? 10 : 6;
    motivos.push(a.vendedores.tipo === "loja" ? "loja verificada" : "autônomo verificado");
  }
  // Engajamento por dia (não total, que premia anúncio velho), com teto.
  const viewsDia = (a.visualizacoes ?? 0) / Math.max(1, idadeDias);
  nota += clamp(Math.log1p(viewsDia) * 1.6, 0, 5);

  // "Tá bonito" 👌🏼: destaque orgânico com teto, sem premiar suspeito/sem foto.
  const suspeito = fipe > 0 && preco > 0 && preco / fipe < 0.65;
  if (fotos > 0 && !suspeito) nota += pontosTaBonito(a.ta_bonito_peso ?? 0);
  const totalBonito = a.ta_bonito ?? 0;
  if (totalBonito >= 10) {
    const motivo = `${totalBonito} tá bonito 👌🏼`;
    if (totalBonito >= 20) motivos.splice(1, 0, motivo); else motivos.push(motivo);
  }

  if (idadeDias > 90) nota -= 30;
  else if (idadeDias > 45) nota -= 15;

  const termos = norm(ctx.q ?? "").split(/\s+/).filter((t) => t.length >= 2);
  if (termos.length) {
    const alvo = norm(`${a.marca} ${a.modelo} ${a.versao ?? ""}`);
    const exatos = termos.filter((t) => alvo.split(/\s+/).includes(t)).length;
    nota += clamp(exatos * 7, 0, 15);
    if (exatos) motivos.unshift("combina com a sua busca");
  }
  return { nota: Math.round(clamp(nota, 0, 100) * 10) / 10, motivos: motivos.slice(0, 3) };
}

/** Ordena por relevância penalizando duplicado do mesmo vendedor (2º em diante). */
export function ordenarRelevancia<T extends AnuncioRelevancia>(itens: T[], ctx: ContextoRelevancia): (T & { relevancia: Pontuacao })[] {
  const vistos = new Map<string, number>();
  return itens
    .map((a) => ({ ...a, relevancia: pontuar(a, ctx) }))
    .sort((x, y) => y.relevancia.nota - x.relevancia.nota || String(y.publicado_em ?? "").localeCompare(String(x.publicado_em ?? "")) || x.id.localeCompare(y.id))
    .map((a) => {
      const dono = a.vendedor_id ?? a.vendedores?.slug ?? "";
      if (!dono) return a;
      const chave = `${dono}|${norm(a.marca)}|${norm(a.modelo)}|${a.ano}`;
      const n = vistos.get(chave) ?? 0;
      vistos.set(chave, n + 1);
      if (n === 0) return a;
      return { ...a, relevancia: { nota: Math.max(0, a.relevancia.nota - 25 * n), motivos: [...a.relevancia.motivos, "anúncio parecido da mesma loja acima"] } };
    })
    .sort((x, y) => y.relevancia.nota - x.relevancia.nota || x.id.localeCompare(y.id));
}
