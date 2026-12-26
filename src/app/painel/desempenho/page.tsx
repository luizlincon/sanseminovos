import Link from "next/link";
import { dicas, duracao, type Metrica } from "@/lib/dicas";
import { data as dia, fone, waLink } from "@/lib/formato";
import { exigirVendedor } from "@/lib/sessao";

export const metadata = { title: "Desempenho" };
type Totais = { visitas: number; pessoas: number; fotos: number; whatsapp: number; compartilhar: number; loja: number; tempo: number; chat: number; contatos: number };

export default async function Desempenho({ searchParams }: { searchParams: Promise<{ dias?: string }> }) {
  const pedido = Number((await searchParams).dias);
  const dias = [7, 30, 90].includes(pedido) ? pedido : 30;
  const { sb, vendedor } = await exigirVendedor();
  const [{ data, error }, { data: interessados }] = await Promise.all([
    sb.rpc("desempenho", { p_vendedor: vendedor.id, p_dias: dias }),
    sb.from("cliente_anuncios").select("cliente_id, anuncios(marca, modelo, ano), clientes_crm!inner(nome, telefone, etapa, criado_em)").eq("vendedor_id", vendedor.id).limit(200),
  ]);
  if (error) throw new Error("Não foi possível calcular o desempenho");
  const d = data as { totais: Totais; dias: { dia: string; visitas: number }[]; anuncios: Metrica[] };
  const t = d.totais;
  const maior = Math.max(1, ...d.dias.map((x) => x.visitas));
  const quem = ((interessados ?? []) as unknown as { cliente_id: string; anuncios: { marca: string; modelo: string; ano: number } | null; clientes_crm: { nome: string; telefone: string; etapa: string; criado_em: string } }[])
    .sort((a, b) => b.clientes_crm.criado_em.localeCompare(a.clientes_crm.criado_em)).slice(0, 15);
  const cartoes: [string, string | number][] = [
    ["Visitas", t.visitas], ["Pessoas diferentes", t.pessoas], ["Cliques nas fotos", t.fotos], ["Tempo médio no anúncio", duracao(t.tempo)],
    ["Cliques no WhatsApp", t.whatsapp], ["Conversas no chat", t.chat], ["Deixaram contato", t.contatos], ["Visitas à sua loja", t.loja],
  ];
  return (
    <div className="space-y-4">
      <div><h1>Desempenho</h1><p className="text-suave">Número real do seu estoque: quem viu, quem favoritou, quem chamou. Anúncio com visita e sem conversa pede foto ou preço novo.</p></div>
      <nav className="flex flex-wrap gap-2" aria-label="Período">
        {[7, 30, 90].map((n) => <Link key={n} href={`/painel/desempenho?dias=${n}`} aria-current={n === dias ? "page" : undefined} className={`chip ${n === dias ? "chip-on" : ""}`}>{n} dias</Link>)}
      </nav>
      <dl className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {cartoes.map(([r, v]) => (
          <div key={r} className="card p-4"><dt className="text-sm text-suave">{r}</dt><dd className="text-2xl font-extrabold tabular-nums">{v}</dd></div>
        ))}
      </dl>
      <section className="card space-y-2">
        <h2>Visitas por dia</h2>
        <div className="flex h-32 items-end gap-px" role="img" aria-label={`Visitas por dia nos últimos ${dias} dias: ${t.visitas} no total, máximo de ${maior} em um dia`}>
          {d.dias.map((x) => <div key={x.dia} title={`${dia(`${x.dia}T12:00:00Z`)}: ${x.visitas}`} className={`flex-1 rounded-t ${x.visitas ? "bg-marca" : "bg-linha"}`} style={{ height: `${Math.max(2, (x.visitas / maior) * 100)}%` }} />)}
        </div>
        <p className="flex justify-between text-xs text-suave"><span>{dia(`${d.dias[0].dia}T12:00:00Z`)}</span><span>hoje</span></p>
      </section>
      <section className="space-y-3">
        <h2>Cada anúncio</h2>
        {!d.anuncios.length && <p className="card">Publique um anúncio para começar a medir.</p>}
        {d.anuncios.map((a) => (
          <article key={a.id} className="card space-y-3" aria-label={a.nome}>
            <h3 className="font-semibold"><Link href={`/painel/anuncios/${a.id}`} className="underline">{a.nome}</Link> <span className="selo">{a.status}</span></h3>
            <dl className="grid grid-cols-3 gap-2 text-sm sm:grid-cols-6">
              {([["Visitas", a.visitas], ["Pessoas", a.pessoas], ["Fotos", a.fotos], ["Tempo", duracao(a.tempo)], ["WhatsApp", a.whatsapp], ["Contatos", a.contatos]] as const).map(([r, v]) => (
                <div key={r}><dt className="text-suave">{r}</dt><dd className="font-semibold">{v}</dd></div>
              ))}
            </dl>
            {dicas(a, dias).length > 0 && <ul className="space-y-1 rounded-2xl bg-fundo p-3 text-sm">{dicas(a, dias).map((x) => <li key={x}><strong>Leitura:</strong> {x}</li>)}</ul>}
          </article>
        ))}
      </section>
      <section className="card space-y-2">
        <h2>Quem demonstrou interesse</h2>
        <p className="text-sm text-suave">Aparecem aqui as pessoas que deixaram nome e telefone, usaram o chat ou chamaram no seu WhatsApp conectado. Quem só olhou é contado, mas não identificado.</p>
        {!quem.length && <p>Ninguém ainda.</p>}
        {quem.map((q, i) => (
          <div key={`${q.cliente_id}-${i}`} className="rounded-2xl bg-fundo p-3 text-sm">
            <Link href={`/painel/crm/${q.cliente_id}`} className="flex min-h-11 items-center font-semibold underline">{q.clientes_crm.nome}</Link>
            <p>{q.anuncios ? `${q.anuncios.marca} ${q.anuncios.modelo} ${q.anuncios.ano}` : "veículo removido"}</p>
            <a href={waLink(q.clientes_crm.telefone, "")} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center underline">{fone(q.clientes_crm.telefone)}</a>
          </div>
        ))}
      </section>
    </div>
  );
}
