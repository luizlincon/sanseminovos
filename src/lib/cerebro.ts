// Cérebro do vendedor: regras transparentes, sem serviço pago e sem enviar nada sozinho.
// Score mede a INTENÇÃO do cliente (não a atividade do vendedor) e cada ponto tem motivo.
export type ClienteCerebro = {
  nome: string; etapa: string; interesse: string; orcamento: number | string | null; pagamento: string; troca_modelo: string;
  troca_valor?: number | string | null; opt_out_em: string | null; consentimento_em: string | null; criado_em: string; etapa_desde: string;
  ultima_recebida_em: string | null; ultima_enviada_em: string | null;
};
export type VisitaCerebro = { status: string; quando: string };
export type Contexto = {
  agora: number; ultimoContato?: string | null; tarefas: { vence_em: string; titulo?: string }[];
  chatPendente?: boolean; visitas?: VisitaCerebro[]; interacoes?: { tipo: string; criado_em: string }[];
};
export type Carro = { id: string; marca: string; modelo: string; ano: number; preco: number | string; tipo?: string };
export type Sugestao = { acao: string; motivo: string; pontos: number; mensagem: string; temperatura: "quente" | "morno" | "frio"; risco?: string | null; score?: number; acionavel?: boolean };
export type Avaliacao = { score: number; temperatura: Sugestao["temperatura"]; motivos: { texto: string; pontos: number }[]; risco: string | null; paradoDias: number };

const dias = (agora: number, d: string) => Math.floor((agora - Date.parse(d)) / 86_400_000);
const norm = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
/** Limiar de silêncio por etapa antes de o cliente começar a esfriar. */
export const LIMIAR_ESFRIAR: Record<string, number> = { novo: 1, conversando: 2, visita: 3, proposta: 2, financiamento: 2 };

/** Último retorno REAL do vendedor: anotação interna e mensagem automática não contam. */
export function ultimoContato(interacoes: { tipo: string; criado_em: string }[], chats: { ultima_de_vendedor: boolean; ultima_em: string; automatica?: boolean }[]) {
  return [
    ...interacoes.filter((i) => !["lead", "whatsapp_recebido", "anotacao", "visita", "compareceu", "faltou"].includes(i.tipo)).map((i) => i.criado_em),
    ...chats.filter((c) => c.ultima_de_vendedor && !c.automatica).map((c) => c.ultima_em),
  ].sort().at(-1);
}

/** Chat pendente de verdade: comprador falou por último E o vendedor ainda não leu. */
export const chatPendente = (conversas: { ultima_de_vendedor: boolean; ultima_em: string; lida_vendedor_em?: string | null }[]) =>
  conversas.some((x) => !x.ultima_de_vendedor && (!x.lida_vendedor_em || x.lida_vendedor_em < x.ultima_em));

export function avaliar(c: ClienteCerebro, ctx: Contexto): Avaliacao {
  const motivos: { texto: string; pontos: number }[] = [];
  const soma = (texto: string, pontos: number) => { if (pontos) motivos.push({ texto, pontos }); return pontos; };
  let score = soma(`etapa ${c.etapa}`, { novo: 10, conversando: 16, visita: 24, proposta: 30, financiamento: 30 }[c.etapa] ?? 6);
  const ultimoCliente = c.ultima_recebida_em;
  const parado = dias(ctx.agora, ultimoCliente ?? c.criado_em);
  if (ultimoCliente && parado <= 2) score += soma("cliente respondeu nos últimos 2 dias", 20);
  else if (ultimoCliente && parado <= 7) score += soma("cliente respondeu nesta semana", 10);
  const visitas = ctx.visitas ?? [];
  if (visitas.some((v) => v.status === "confirmada" && Date.parse(v.quando) > ctx.agora)) score += soma("visita confirmada marcada", 20);
  if ((ctx.interacoes ?? []).some((i) => (i.tipo === "visita" || i.tipo === "compareceu") && dias(ctx.agora, i.criado_em) <= 3)) score += soma("visitou a loja há pouco", 15);
  if ((ctx.interacoes ?? []).some((i) => i.tipo === "proposta")) score += soma("proposta registrada", 8);
  if (c.orcamento) score += soma("orçamento informado", 10);
  if (c.pagamento) score += soma("forma de pagamento definida", 5);
  if (c.troca_modelo && Number(c.troca_valor ?? 0) > 0) score += soma("troca avaliada", 5);
  const limiar = LIMIAR_ESFRIAR[c.etapa] ?? 3;
  if (parado > limiar) score += soma(`${parado} dias sem resposta do cliente`, -Math.min(30, (parado - limiar) * 3));
  score = Math.max(0, Math.min(100, Math.round(score)));
  const temperatura = score >= 55 ? "quente" : score >= 30 ? "morno" : "frio";
  const risco = temperatura !== "frio" && parado >= limiar
    ? `esfriando: ${parado} ${parado === 1 ? "dia" : "dias"} sem resposta`
    : parado >= 15 ? `parado há ${parado} dias` : null;
  return { score, temperatura, motivos, risco, paradoDias: parado };
}

export function sugerir(c: ClienteCerebro, ctx: Contexto): Sugestao | null {
  if (c.etapa === "fechado" || c.etapa === "perdido") return null;
  const nome = c.nome.split(" ")[0];
  const carro = c.interesse || "o veículo";
  const av = avaliar(c, ctx);
  const contatos = [ctx.ultimoContato, c.ultima_enviada_em].filter(Boolean) as string[];
  const ultimoVendedor = contatos.sort().at(-1) ?? null;
  const semResposta = !!c.ultima_recebida_em && (!ultimoVendedor || c.ultima_recebida_em > ultimoVendedor);
  const podeMensagem = !c.opt_out_em && (!!c.consentimento_em || !!c.ultima_recebida_em);
  const s = (acao: string, motivo: string, prioridade: number, mensagem: string, acionavel = true): Sugestao => ({
    acao, motivo, temperatura: av.temperatura, score: av.score, risco: av.risco, acionavel,
    mensagem: podeMensagem ? mensagem : "",
    pontos: prioridade + Math.round(av.score / 5) + (av.risco?.startsWith("esfriando") ? 8 : 0),
  });

  if (c.opt_out_em) return s("Só falar se ele procurar", "Pediu para não receber mensagens", 1, "", false);
  if (ctx.chatPendente) return s("Responder no chat", "Mensagem do cliente esperando leitura", 100, "");
  if (semResposta) return s("Responder agora", "O cliente escreveu e ainda não teve retorno", 95, `Oi ${nome}, vi sua mensagem sobre ${carro}. `);

  const visitas = [...(ctx.visitas ?? [])].sort((a, b) => a.quando.localeCompare(b.quando));
  const passada = visitas.find((v) => v.status === "confirmada" && Date.parse(v.quando) < ctx.agora);
  if (passada) return s("Registrar o desfecho da visita", "Visita confirmada já passou: veio ou faltou?", 92, `Oi ${nome}, não conseguimos nos falar no horário da visita. Quer remarcar para ver ${carro}?`);
  const pendente = visitas.find((v) => v.status === "pendente" && Date.parse(v.quando) > ctx.agora);
  if (pendente) return s("Confirmar a visita pedida", "Cliente pediu horário e espera confirmação", 90, `Oi ${nome}, confirmando sua visita para ver ${carro}. Está de pé?`);
  const proxima = visitas.find((v) => v.status === "confirmada" && Date.parse(v.quando) > ctx.agora);
  if (proxima && Date.parse(proxima.quando) - ctx.agora <= 24 * 3600_000)
    return s("Preparar a visita", "Visita confirmada nas próximas 24h: deixe o veículo pronto", 85, `Oi ${nome}, tudo certo para sua visita? ${carro} estará pronto para você ver.`);

  const vencida = ctx.tarefas.some((t) => Date.parse(t.vence_em) < ctx.agora);
  if (vencida) return s("Fazer a tarefa atrasada", "Existe lembrete vencido", 88, `Oi ${nome}, conforme combinado, estou retornando sobre ${carro}.`);
  if (c.etapa === "novo" && !ultimoVendedor && !c.ultima_recebida_em)
    return s("Fazer o primeiro contato", av.paradoDias >= 1 ? `Lead novo esperando há ${av.paradoDias} ${av.paradoDias === 1 ? "dia" : "dias"}` : "Lead novo sem nenhum contato", 80 + Math.min(10, av.paradoDias * 2), `Oi ${nome}, tudo bem? Vi seu interesse em ${carro}. Posso te ajudar?`);

  const naEtapa = dias(ctx.agora, c.etapa_desde);
  if (c.etapa === "financiamento" && naEtapa >= 2) return s("Cobrar retorno do financiamento", `${naEtapa} dias em financiamento`, 72, `Oi ${nome}, passando para atualizar você sobre o financiamento de ${carro}.`);
  if (c.etapa === "proposta" && av.paradoDias >= 2) return s("Retomar a proposta", av.risco ?? `${av.paradoDias} dias sem resposta`, 68, `Oi ${nome}, ficou alguma dúvida sobre a proposta de ${carro}?`);
  if (c.etapa === "visita" && !proxima && !pendente) return s("Marcar o dia da visita", "Sem data agendada", 62, `Oi ${nome}, qual o melhor dia para você ver ${carro}?`);

  // Tarefa futura próxima é a próxima ação: não compete com "retomar" genérico.
  const futura = ctx.tarefas.filter((t) => Date.parse(t.vence_em) >= ctx.agora).sort((a, b) => a.vence_em.localeCompare(b.vence_em))[0];
  if (futura && Date.parse(futura.vence_em) - ctx.agora <= 48 * 3600_000)
    return s(futura.titulo || "Cumprir o lembrete marcado", "Próximo passo já agendado", 40, "");

  // Cadência de retomada com degrau, cooldown desde a última tentativa e parada.
  const desdeTentativa = ultimoVendedor ? dias(ctx.agora, ultimoVendedor) : 99;
  if (av.paradoDias >= 2 && !futura && desdeTentativa >= 2) {
    const degrau = av.paradoDias >= 15 ? 4 : av.paradoDias >= 10 ? 3 : av.paradoDias >= 5 ? 2 : 1;
    if (degrau === 4) return s("Última tentativa ou arquivar", `${av.paradoDias} dias sem resposta: ligue ou marque como perdido com motivo`, 45, `Oi ${nome}, vou encerrar por aqui para não te incomodar. Se ainda procurar ${carro}, é só chamar.`);
    const textos = ["", `Oi ${nome}, ainda está procurando ${carro}?`, `Oi ${nome}, chegou opção nova parecida com ${carro}. Quer que eu te mande?`, `Oi ${nome}, consigo melhorar a condição de ${carro} esta semana. Vale uma conversa?`];
    return s("Retomar a conversa", `${av.paradoDias} dias sem resposta · tentativa ${degrau} de 3`, 50 + degrau * 3, textos[degrau]);
  }
  // Cliente aberto nunca fica invisível: sempre há um próximo passo datável.
  return s("Agendar o próximo passo", futura ? "Lembrete distante: confirme se a data continua boa" : "Nenhum lembrete aberto", 30, "", false);
}

export function camposFaltando(c: ClienteCerebro) {
  return [!c.interesse && "veículo de interesse", !c.orcamento && "orçamento", !c.pagamento && "forma de pagamento",
    c.pagamento === "troca" && !c.troca_modelo && "veículo da troca", !c.consentimento_em && !c.opt_out_em && "autorização de contato"].filter(Boolean) as string[];
}

const ALIASES: Record<string, string> = { vw: "volkswagen", gm: "chevrolet", chevy: "chevrolet" };
const palavras = (s: string) => norm(s).split(/[^a-z0-9.]+/).filter((p) => p.length >= 2).map((p) => ALIASES[p] ?? p);

/**
 * Estoque que combina de verdade: exige relação com o interesse (ou o anúncio
 * de origem), respeita tipo e teto (orçamento + troca), ano próximo e preço
 * crescente dentro da faixa — nunca "os 3 mais caros".
 */
export function combinam(
  c: Pick<ClienteCerebro, "interesse" | "orcamento" | "pagamento" | "troca_valor"> & { tipo?: string },
  estoque: Carro[],
  relacoes: { anuncio_id: string; relacao: string }[] = [],
): (Carro & { motivos: string[] })[] {
  const anoInteresse = Number(norm(c.interesse).match(/\b(19|20)\d\d\b/)?.[0] ?? 0) || null;
  const termos = palavras(c.interesse).filter((p) => !/^(19|20)\d\d$/.test(p));
  const teto = c.orcamento ? Number(c.orcamento) * 1.05 + (c.pagamento === "troca" ? Number(c.troca_valor ?? 0) : 0) : Infinity;
  if (!termos.length && !relacoes.length) return [];
  const rel = new Map(relacoes.map((r) => [r.anuncio_id, r.relacao]));
  return estoque
    .filter((a) => (!c.tipo || !a.tipo || a.tipo === c.tipo) && Number(a.preco) <= teto)
    .map((a) => {
      const alvo = palavras(`${a.marca} ${a.modelo}`);
      const acertos = termos.filter((t) => alvo.includes(t)).length;
      const motivos: string[] = [];
      let nota = acertos * 10;
      if (rel.has(a.id)) { nota += 50; motivos.push(rel.get(a.id) === "origem" ? "foi o anúncio que trouxe o cliente" : "ele perguntou por este"); }
      if (acertos) motivos.push("mesmo modelo que ele procura");
      if (nota > 0 && anoInteresse && Math.abs(a.ano - anoInteresse) <= 2) { nota += 6 - Math.abs(a.ano - anoInteresse) * 2; motivos.push(`ano próximo de ${anoInteresse}`); }
      if (nota > 0 && c.orcamento && Number(a.preco) <= Number(c.orcamento)) { nota += 4; motivos.push("dentro do orçamento"); }
      return { ...a, motivos, nota };
    })
    .filter((x) => x.nota > 0)
    .sort((x, y) => y.nota - x.nota || Number(x.preco) - Number(y.preco))
    .slice(0, 3)
    .map(({ nota: _nota, ...a }) => a);
}
