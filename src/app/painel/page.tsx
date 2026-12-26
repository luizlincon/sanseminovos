import Link from "next/link";
import { lerNotificacoes } from "@/app/acoes/crm";
import Botao from "@/components/Botao";
import ListaTarefas, { type Tarefa } from "@/components/ListaTarefas";
import { Temperatura } from "@/components/Assistente";
import { sugerir, ultimoContato, type ClienteCerebro } from "@/lib/cerebro";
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
    sb.from("clientes_crm").select("*, interacoes(criado_em, tipo), tarefas_lembretes(vence_em, status), conversas(ultima_de_vendedor, ultima_em, lida_vendedor_em)").eq("vendedor_id", vendedor.id).limit(1000),
    sb.from("notificacoes").select("id, texto, cliente_id, criado_em").eq("vendedor_id", vendedor.id).is("lida_em", null).order("criado_em", { ascending: false }).limit(20),
  ]);
  const { count: pendentes } = await sb.from("visitas").select("id", { count: "exact", head: true }).eq("vendedor_id", vendedor.id).eq("status", "pendente").gt("quando", new Date(agora).toISOString());
  type Linha = ClienteCerebro & { id: string; telefone: string; interacoes: { criado_em: string; tipo: string }[]; tarefas_lembretes: { vence_em: string; status: string }[]; conversas: { ultima_de_vendedor: boolean; ultima_em: string }[] };
  const fazer = ((clientes ?? []) as unknown as Linha[]).map((c) => ({
    c,
    s: sugerir(c, {
      agora,
      // o que o próprio vendedor registrou ou enviou
      ultimoContato: ultimoContato(c.interacoes, c.conversas),
      tarefas: c.tarefas_lembretes.filter((t) => t.status === "aberta"),
      chatPendente: c.conversas.some((x) => !x.ultima_de_vendedor),
    }),
  })).filter((x) => x.s).sort((a, b) => b.s!.pontos - a.s!.pontos).slice(0, 8);
  const aberto = clientes?.filter((c) => c.etapa !== "fechado" && c.etapa !== "perdido") ?? [];
  return (
    <div className="space-y-5">
      <h1>Olá, {vendedor.nome_publico}</h1>
      {vendedor.status !== "aprovado" && (
        <p className="rounded-2xl bg-amber-50 p-4 text-amber-900">
          {vendedor.status === "pendente" ? "Verificação em análise. Você já pode cadastrar clientes e preparar anúncios." : `Verificação recusada: ${vendedor.motivo_status}`}
        </p>
      )}
      <div className="flex flex-wrap gap-2"><Link href="/painel/crm/novo" className="btn-1">Novo cliente</Link><Link href="/painel/anuncios/novo" className="btn-2">Anunciar veículo</Link>{vendedor.tipo === "loja" && <Link href="/painel/visitas" className="btn-2">Visitas{!!pendentes && ` (${pendentes} a confirmar)`}</Link>}</div>
      <section className="card space-y-3">
        <h2>O que fazer agora</h2>
        {!fazer.length && <p className="text-suave">Tudo em dia com seus clientes.</p>}
        {fazer.map(({ c, s }) => (
          <div key={c.id} className="rounded-2xl border border-linha p-3">
            <Link href={`/painel/crm/${c.id}`} className="block min-h-11">
              <p className="flex items-center justify-between gap-2 font-medium"><span className="truncate">{c.nome}</span><Temperatura t={s!.temperatura} /></p>
              <p className="text-sm"><strong>{s!.acao}</strong> <span className="text-suave">· {s!.motivo}</span></p>
            </Link>
            {s!.mensagem && <a className="btn-2 mt-2" href={waLink(c.telefone, s!.mensagem)} target="_blank" rel="noopener noreferrer">WhatsApp com texto pronto</a>}
          </div>
        ))}
      </section>
      <section className="card space-y-3">
        <h2>Para hoje ({tarefas?.length ?? 0})</h2>
        {tarefas?.length ? <ListaTarefas itens={tarefas as unknown as Tarefa[]} volta="/painel" agora={agora} /> : <p className="text-suave">Nada pendente para hoje.</p>}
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
          {ETAPAS.map(([c, t]) => <Link key={c} href={`/painel/crm?etapa=${c}`} className="rounded-2xl bg-fundo p-3"><span className="block text-2xl font-semibold">{clientes?.filter((x) => x.etapa === c).length ?? 0}</span><span className="text-sm">{t}</span></Link>)}
        </div>
      </section>
    </div>
  );
}
