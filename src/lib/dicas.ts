export type Metrica = {
  id: string; nome: string; status: string; preco: number; fipe_valor: number | null; descricao: number; total_fotos: number;
  visitas: number; pessoas: number; fotos: number; whatsapp: number; tempo: number; contatos: number;
};

/** O que fazer para o anúncio render mais. Regras simples, na ordem de importância. */
export function dicas(a: Metrica, diasPeriodo = 30): string[] {
  if (a.status !== "ativo") return [];
  const d: string[] = [];
  if (a.total_fotos < 6) d.push(`Coloque mais fotos (tem ${a.total_fotos}; o ideal é 6 ou mais).`);
  if (a.descricao < 80) d.push("Escreva uma descrição: revisões, pneus, IPVA, único dono.");
  if (a.fipe_valor && Number(a.preco) > Number(a.fipe_valor) * 1.1) d.push(`Preço ${Math.round((Number(a.preco) / Number(a.fipe_valor) - 1) * 100)}% acima da FIPE: explique o motivo ou reveja.`);
  if (a.fipe_valor && Number(a.preco) < Number(a.fipe_valor) * 0.75) d.push("Preço bem abaixo da FIPE gera desconfiança: confira o valor ou explique o motivo na descrição.");
  const visitasDia = a.visitas / Math.max(1, diasPeriodo);
  if (a.visitas >= 20 && !a.contatos && !a.whatsapp) d.push("Muita gente vê e ninguém chama: compare o preço com anúncios parecidos.");
  if (a.visitas >= 10 && !a.fotos) d.push("Ninguém abre as fotos: troque a capa por uma foto de frente, em boa luz.");
  if (diasPeriodo >= 7 && visitasDia < 0.5) d.push("Poucas visitas para o período: compartilhe o link no status do WhatsApp e nas redes.");
  return d;
}
export const duracao = (s: number) => (s >= 60 ? `${Math.floor(s / 60)} min ${s % 60} s` : `${s} s`);
