import { lerFicha } from "./ficha";

/** Qualidade do anúncio 0–100, explicável e acionável. Não é ranking pago nem selo público. */
export type AnuncioQualidade = {
  tipo: string; preco: number | string; ano: number; km: number; versao?: string; cidade?: string;
  cambio?: string; combustivel?: string; descricao?: string | null; ficha?: unknown;
  fipe_valor?: number | null; total_fotos: number;
};
export type Qualidade = { nota: number; faixa: "incompleto" | "bom" | "excelente"; acoes: string[]; pontos: { texto: string; pontos: number; maximo: number }[] };

export function qualidade(a: AnuncioQualidade): Qualidade {
  const pontos: Qualidade["pontos"] = [];
  const acoes: string[] = [];
  const add = (texto: string, p: number, maximo: number, acao?: string) => {
    pontos.push({ texto, pontos: Math.round(p), maximo });
    if (acao && p < maximo) acoes.push(acao);
    return p;
  };
  let nota = 0;
  nota += add("fotos", a.total_fotos >= 10 ? 25 : a.total_fotos >= 6 ? 20 : a.total_fotos >= 3 ? 12 : a.total_fotos * 3, 25,
    a.total_fotos < 6 ? `Coloque mais fotos (tem ${a.total_fotos}; 6 ou mais vende melhor, 10 é o ideal).` : undefined);
  const desc = (a.descricao ?? "").trim();
  const sinais = ["revis", "ipva", "dono", "pneu", "manual", "chave reserva", "garantia"].filter((s) => desc.toLowerCase().includes(s)).length;
  nota += add("descrição", Math.min(10, desc.length / 30) + Math.min(5, sinais * 1.5), 15,
    desc.length < 120 ? "Descreva revisões, pneus, IPVA, dono anterior e o que já foi trocado." : undefined);
  const f = lerFicha(a.ficha);
  const campos = [a.cambio, a.combustivel, f.cor, f.carroceria, f.motor, f.final_placa].filter((v) => v != null && v !== "").length;
  nota += add("ficha técnica", Math.min(25, campos * 2 + Math.min(8, (f.itens?.length ?? 0)) + Math.min(5, (f.extras?.length ?? 0) * 1.5)), 25,
    campos < 5 ? "Complete a ficha: câmbio, combustível, cor, opcionais e situação (IPVA, troca, dono)." : undefined);
  const fipe = Number(a.fipe_valor ?? 0), preco = Number(a.preco);
  let precoPts = 8, precoAcao: string | undefined = "Consulte a FIPE do veículo para o comprador comparar o preço.";
  if (fipe > 0) {
    const r = preco / fipe;
    precoPts = r < 0.7 ? 4 : r <= 1.1 ? 20 : r <= 1.25 ? 12 : 5;
    precoAcao = r < 0.7 ? "Preço muito abaixo da FIPE gera desconfiança: confira o valor ou explique o motivo."
      : r > 1.1 ? `Preço ${Math.round((r - 1) * 100)}% acima da FIPE: explique o motivo ou reveja.` : undefined;
  }
  nota += add("preço × FIPE", precoPts, 20, precoAcao);
  const idade = Math.max(0, new Date().getFullYear() - a.ano);
  const kmCoerente = a.km <= Math.max(20000, idade * 30000);
  nota += add("base do anúncio", (a.versao ? 5 : 0) + (a.cidade ? 5 : 0) + (kmCoerente ? 5 : 0), 15,
    !a.versao ? "Informe a versão completa do veículo." : !kmCoerente ? "Confira a quilometragem: está alta para o ano e pode afastar comprador." : undefined);
  nota = Math.max(0, Math.min(100, Math.round(nota)));
  return { nota, faixa: nota >= 80 ? "excelente" : nota >= 55 ? "bom" : "incompleto", acoes: acoes.slice(0, 3), pontos };
}
