import Link from "next/link";
import { lerNotificacoes } from "@/app/acoes/crm";
import AtivarPush from "@/components/AtivarPush";
import Botao from "@/components/Botao";
import ListaTarefas, { type Tarefa } from "@/components/ListaTarefas";
import { Temperatura } from "@/components/Assistente";
import { chatPendente, sugerir, ultimoContato, type ClienteCerebro } from "@/lib/cerebro";
import { ETAPAS } from "@/lib/crm";
import { dataHora, dinheiro, waLink } from "@/lib/formato";
import { exigirVendedor } from "@/lib/sessao";

export default async function Hoje() {
  const { sb, vendedor } = await exigirVendedor();
  const agora = new Date().getTime();
  // fim do dia em Brasília
  const fimHoje = new Date(`${new Date(agora - 3 * 3600_000).toISOString().slice(0, 10)}T23:59:59-03:00`).toISOString();
  const [{ data: tarefas }, { data: clientes }, { data: notas }] = await Promise.all([
    sb.from("tarefas_lembretes").select("id, titulo, vence_em, cliente_id, clientes_crm(nome, telefone)").eq("vendedor_id", vendedor.id).eq("status", "aberta").lte("vence_em", fimHoje).order("vence_em").limit(100),
    sb.from("clientes_crm").select("*, interacoes(criado_em, tipo), tarefas_lembretes(vence_em, titulo, status), conversas(ultima_de_vendedor, ultima_em, lida_vendedor_em), visitas(status, quando)").eq("vendedor_id", vendedor.id).limit(1000),
    sb.from("notificacoes").select("id, texto, cliente_id, criado_em").eq("vendedor_id", vendedor.id).is("lida_em", null).order("criado_em", { ascending: false }).limit(20),
  ]);
  const inicioHoje = new Date(`${new Date(agora - 3 * 3600_000).toISOString().slice(0, 10)}T00:00:00-03:00`).toISOString();
  const [{ count: leadsHoje }, { count: ativos }] = await Promise.all([
    sb.from("leads").select("id", { count: "exact", head: true }).eq("vendedor_id", vendedor.id).gte("criado_em", inicioHoje),
    sb.from("anuncios").select("id", { count: "exact", head: true }).eq("vendedor_id", vendedor.id).eq("status", "ativo"),
  ]);
  const { count: pendentes } = await sb.from("visitas").select("id", { count: "exact", head: true }).eq("vendedor_id", vendedor.id).eq("status", "pendente").gt("quando", new Date(agora).toISOString());
  type Linha = ClienteCerebro & { id: string; telefone: string; interacoes: { criado_em: string; tipo: string }[]; tarefas_lembretes: { vence_em: string; titulo: string; status: string }[]; conversas: { ultima_de_vendedor: boolean; ultima_em: string; lida_vendedor_em: string | null }[]; visitas: { status: string; quando: string }[] };
  const fazer = ((clientes ?? []) as unknown as Linha[]).map((c) => ({
    c,
    s: sugerir(c, {
      agora,
      // o que o próprio vendedor registrou ou enviou
      ultimoContato: ultimoContato(c.interacoes, c.conversas),
      tarefas: c.tarefas_lembretes.filter((t) => t.status === "aberta"),
      chatPendente: chatPendente(c.conversas), visitas: c.visitas, interacoes: c.interacoes,
    }),
  })).filter((x) => x.s?.acionavel);
  const totalChamar = fazer.length;
  const topChamar = [...fazer].sort((a, b) => b.s!.pontos - a.s!.pontos).slice(0, 8);
  const aberto = clientes?.filter((c) => c.etapa !== "fechado" && c.etapa !== "perdido") ?? [];
  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-bold tracking-[0.18em] text-suave uppercase">{new Date(agora).toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo", weekday: "long", day: "numeric", month: "long" })}</p>
        <h1>Hoje na {vendedor.nome_publico}</h1>
      </div>
      {vendedor.status !== "aprovado" && (
        <p className="rounded-2xl bg-amber-50 p-4 text-amber-900">
          {vendedor.status === "pendente" ? "Verificação em análise. Você já pode cadastrar clientes e preparar anúncios." : `Verificação recusada: ${vendedor.motivo_status}`}
        </p>
      )}
      <dl className="grid grid-cols-1 gap-3 min-[360px]:grid-cols-2 xl:grid-cols-4">
        {([
          ["Leads novos hoje", String(leadsHoje ?? 0), "/painel/desempenho"],
          ["Clientes para chamar", String(totalChamar), "/painel/crm"],
          ["Valor em negociação", dinheiro(aberto.reduce((s, c) => s + Number(c.orcamento ?? 0), 0)), "/painel/crm"],
          ["Anúncios ativos", String(ativos ?? 0), "/painel/anuncios"],
        ] as const).map(([rotulo, valor, href]) => (
          <Link key={rotulo} href={href} className="card p-4 transition hover:-translate-y-0.5">
            <dt className="text-sm text-suave">{rotulo}</dt>
            <dd className="preco text-[22px] whitespace-nowrap text-tinta sm:text-[26px]">{valor}</dd>
          </Link>
        ))}
      </dl>
      {!!pendentes && <p className="rounded-2xl bg-chamada/40 p-4 font-semibold">{pendentes} visita{pendentes > 1 ? "s" : ""} esperando confirmação. <Link className="underline" href="/painel/visitas">Confirmar agora</Link></p>}
      <AtivarPush contexto="Aviso de lead novo, mensagem no chat e lembrete do CRM neste aparelho." />
      <section className="card space-y-3">
        <h2>Quem chamar agora</h2>
        {!topChamar.length && <p className="text-suave">Tudo em dia. Nenhum cliente esperando retorno agora — compartilhe sua loja ou cadastre quem passou no pátio.</p>}
        {topChamar.map(({ c, s }) => (
          <div key={c.id} className="rounded-2xl border border-linha p-3">
            <Link href={`/painel/crm/${c.id}`} className="block min-h-11">
              <p className="flex items-center justify-between gap-2 font-medium"><span className="truncate">{c.nome}</span><Temperatura t={s!.temperatura} /></p>
              <p className="text-sm"><strong>{s!.acao}</strong> <span className="text-suave">· {s!.motivo}</span>{s!.risco && <span className="selo ml-2 bg-chamada/50">{s!.risco}</span>}</p>
            </Link>
            {s!.mensagem && <a className="btn-zap mt-2" href={waLink(c.telefone, s!.mensagem)} target="_blank" rel="noopener noreferrer">WhatsApp com texto pronto</a>}
          </div>
        ))}
      </section>
      <section className="card space-y-3">
        <h2>Lembretes de hoje ({tarefas?.length ?? 0})</h2>
        {tarefas?.length ? <ListaTarefas itens={tarefas as unknown as Tarefa[]} volta="/painel" agora={agora} /> : <p className="text-suave">Nenhum lembrete vencendo hoje. Ao falar com um cliente, deixe o próximo retorno marcado na ficha dele.</p>}
      </section>
      {!!notas?.length && (
        <section className="card space-y-2">
          <h2>Novidades</h2>
          {notas.map((n) => <p key={n.id}>{n.cliente_id ? <Link className="underline" href={`/painel/crm/${n.cliente_id}`}>{n.texto}</Link> : n.texto} <span className="text-sm text-suave">{dataHora(n.criado_em)}</span></p>)}
          <form action={lerNotificacoes}><Botao className="btn-2">Marcar como lidas</Botao></form>
        </section>
      )}
      <section className="card">
        <h2>Funil</h2>
        <p className="mb-3 text-suave">Valor em negociação (orçamentos): {dinheiro(aberto.reduce((s, c) => s + Number(c.orcamento ?? 0), 0))}</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {ETAPAS.map(([c, t]) => { const daEtapa = clientes?.filter((x) => x.etapa === c) ?? []; return (
            <Link key={c} href={`/painel/crm?etapa=${c}`} className="rounded-2xl bg-fundo p-3 transition hover:bg-linha/60">
              <span className="block text-2xl font-extrabold tabular-nums">{daEtapa.length}</span>
              <span className="block text-sm font-semibold">{t}</span>
              <span className="block text-xs text-suave">{dinheiro(daEtapa.reduce((s, x) => s + Number(x.orcamento ?? 0), 0))} em orçamento</span>
            </Link>); })}
        </div>
      </section>
    </div>
  );
}
