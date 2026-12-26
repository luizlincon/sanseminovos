export const ETAPAS = [
  ["novo", "Novo lead"], ["conversando", "Conversando"], ["visita", "Visita / test drive"], ["proposta", "Proposta"],
  ["financiamento", "Financiamento"], ["fechado", "Fechado"], ["perdido", "Perdido"],
] as const;
export const nomeEtapa = (c: string) => ETAPAS.find((e) => e[0] === c)?.[1] ?? c;
export const PAGAMENTOS = [["", "Não informado"], ["avista", "À vista"], ["financiado", "Financiado"], ["troca", "Com troca"]] as const;
export const ORIGENS = [["balcao", "Balcão"], ["marketplace", "Anúncio do site"], ["indicacao", "Indicação"], ["instagram", "Instagram"], ["whatsapp", "WhatsApp"], ["outro", "Outro"]] as const;
export const TIPOS_TAREFA = [["ligar", "Ligar"], ["whatsapp", "Mandar WhatsApp"], ["visita", "Visita / test drive"], ["financiamento", "Retorno de financiamento"]] as const;
export const INTERACOES: Record<string, string> = { ligacao: "Liguei", whatsapp_enviado: "Mandei mensagem", whatsapp_recebido: "Recebi mensagem", visita: "Visitou", compareceu: "Compareceu à visita", faltou: "Faltou à visita", proposta: "Fez proposta", anotacao: "Anotação", lead: "Lead do site" };
export const TEXTO_CONSENTIMENTO_BALCAO = "O cliente autorizou contato pelo WhatsApp sobre a compra do veículo.";
