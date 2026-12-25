// Cérebro do vendedor: regras transparentes, sem serviço pago e sem enviar nada sozinho.
export type ClienteCerebro = {
  nome: string; etapa: string; interesse: string; orcamento: number | string | null; pagamento: string; troca_modelo: string;
  opt_out_em: string | null; consentimento_em: string | null; criado_em: string; etapa_desde: string;
  ultima_recebida_em: string | null; ultima_enviada_em: string | null;
};
export type Contexto = { agora: number; ultimoContato?: string | null; tarefas: { vence_em: string }[]; chatPendente?: boolean };
export type Carro = { id: string; marca: string; modelo: string; ano: number; preco: number | string };
export type Sugestao = { acao: string; motivo: string; pontos: number; mensagem: string; temperatura: "quente" | "morno" | "frio" };

const dias = (agora: number, d: string) => Math.floor((agora - Date.parse(d)) / 86_400_000);
const norm = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

/** Último retorno do vendedor: o que ele registrou ou respondeu no chat. */
export function ultimoContato(interacoes: { tipo: string; criado_em: string }[], chats: { ultima_de_vendedor: boolean; ultima_em: string }[]) {
  return [
    ...interacoes.filter((i) => !["lead", "whatsapp_recebido"].includes(i.tipo)).map((i) => i.criado_em),
    ...chats.filter((c) => c.ultima_de_vendedor).map((c) => c.ultima_em),
  ].sort().at(-1);
}

export function sugerir(c: ClienteCerebro, ctx: Contexto): Sugestao | null {
  if (c.etapa === "fechado" || c.etapa === "perdido") return null;
  const nome = c.nome.split(" ")[0];
  const carro = c.interesse || "o veículo";
  const contatos = [ctx.ultimoContato, c.ultima_enviada_em, c.ultima_recebida_em].filter(Boolean) as string[];
  const ultimo = contatos.sort().at(-1) ?? null;
  const parado = dias(ctx.agora, ultimo ?? c.criado_em);
  const semResposta = !!c.ultima_recebida_em && (!c.ultima_enviada_em || c.ultima_recebida_em > c.ultima_enviada_em)
    && (!ctx.ultimoContato || c.ultima_recebida_em > ctx.ultimoContato);

  let pontos = { novo: 2, conversando: 2, visita: 4, proposta: 5, financiamento: 5 }[c.etapa] ?? 1;
  if (c.orcamento) pontos += 1;
  if (c.pagamento) pontos += 1;
  if (parado <= 2) pontos += 2;
  if (parado > 7) pontos -= 3;
  const temperatura = pontos >= 6 ? "quente" : pontos >= 3 ? "morno" : "frio";

  const s = (acao: string, motivo: string, prioridade: number, mensagem: string): Sugestao => ({
    acao, motivo, temperatura, mensagem: c.opt_out_em ? "" : mensagem,
    pontos: prioridade + (temperatura === "quente" ? 5 : temperatura === "morno" ? 2 : 0),
  });
  if (ctx.chatPendente) return s("Responder no chat", "Há mensagem esperando resposta", 100, "");
  if (c.opt_out_em) return s("Só falar se ele procurar", "Pediu para não receber mensagens", 1, "");
  if (semResposta) return s("Responder agora", "O cliente escreveu e ainda não teve retorno", 95, `Oi ${nome}, vi sua mensagem sobre ${carro}. `);
  if (ctx.tarefas.some((t) => Date.parse(t.vence_em) < ctx.agora)) return s("Fazer a tarefa atrasada", "Existe lembrete vencido", 90, `Oi ${nome}, conforme combinado, estou retornando sobre ${carro}.`);
  if (c.etapa === "novo" && !ultimo) return s("Fazer o primeiro contato", "Lead novo sem nenhum contato", 80, `Oi ${nome}, tudo bem? Vi seu interesse em ${carro}. Posso te ajudar?`);
  const naEtapa = dias(ctx.agora, c.etapa_desde);
  if (c.etapa === "financiamento" && naEtapa >= 2) return s("Cobrar retorno do financiamento", `${naEtapa} dias em financiamento`, 70, `Oi ${nome}, passando para atualizar você sobre o financiamento de ${carro}.`);
  if (c.etapa === "proposta" && parado >= 2) return s("Retomar a proposta", `${parado} dias sem contato`, 65, `Oi ${nome}, ficou alguma dúvida sobre a proposta de ${carro}?`);
  if (c.etapa === "visita" && !ctx.tarefas.length) return s("Marcar o dia da visita", "Sem data agendada", 60, `Oi ${nome}, qual o melhor dia para você ver ${carro}?`);
  if (parado >= 2) return s("Retomar a conversa", `${parado} dias sem contato`, 50, `Oi ${nome}, ainda está procurando ${carro}?`);
  if (!ctx.tarefas.length) return s("Agendar o próximo passo", "Nenhum lembrete aberto", 30, "");
  return null;
}

export function camposFaltando(c: ClienteCerebro) {
  return [!c.interesse && "veículo de interesse", !c.orcamento && "orçamento", !c.pagamento && "forma de pagamento",
    c.pagamento === "troca" && !c.troca_modelo && "veículo da troca", !c.consentimento_em && !c.opt_out_em && "autorização de contato"].filter(Boolean) as string[];
}

/** Carros do estoque que cabem no orçamento (+10%) e lembram o que o cliente procura. */
export function combinam(c: Pick<ClienteCerebro, "interesse" | "orcamento">, estoque: Carro[]): Carro[] {
  const palavras = norm(c.interesse).split(/\s+/).filter((p) => p.length >= 2 && !/^(19|20)\d\d$/.test(p));
  const teto = c.orcamento ? Number(c.orcamento) * 1.1 : Infinity;
  if (!c.orcamento && !palavras.length) return [];
  return estoque
    .filter((a) => Number(a.preco) <= teto)
    .map((a) => ({ a, nota: norm(`${a.marca} ${a.modelo}`).split(/\s+/).filter((p) => palavras.includes(p)).length }))
    .filter((x) => x.nota > 0 || !!c.orcamento)
    .sort((x, y) => y.nota - x.nota || Number(y.a.preco) - Number(x.a.preco))
    .slice(0, 3).map((x) => x.a);
}
