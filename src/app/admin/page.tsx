import Link from "next/link";
import * as acao from "@/app/acoes/admin";
import Botao from "@/components/Botao";
import { data, dinheiro, fone, fotoUrl } from "@/lib/formato";
import { exigirAdmin } from "@/lib/sessao";

export const metadata = { title: "Moderação", robots: { index: false } };

export default async function Admin() {
  const { sb } = await exigirAdmin();
  const [fila, ativos, denuncias, revisao, decisoes, abuso] = await Promise.all([
    sb.from("vendedores").select("*, lojas(cnpj, endereco, responsavel, fachada_path), vendedores_autonomos(cpf)").eq("status", "pendente").order("criado_em"),
    sb.from("vendedores").select("id, nome_publico, tipo").eq("status", "aprovado").order("nome_publico").limit(200),
    sb.from("denuncias").select("id, motivo, detalhe, criado_em, anuncio_id, anuncios(marca, modelo)").eq("status", "aberta").order("criado_em"),
    sb.from("anuncios").select("id, marca, modelo, ano, preco, fotos_anuncio(path)").eq("em_revisao", true).neq("status", "removido"),
    sb.from("moderacao").select("id, alvo_tipo, decisao, motivo, criado_em").order("criado_em", { ascending: false }).limit(30),
    sb.from("auditoria_envios").select("vendedor_id, resultado").order("id", { ascending: false }).limit(500),
  ]);
  const porVendedor = new Map<string, { total: number; falhas: number }>();
  for (const e of abuso.data ?? []) {
    const x = porVendedor.get(e.vendedor_id) ?? { total: 0, falhas: 0 };
    x.total++;
    if (/^(erro|bloqueado)/.test(e.resultado)) x.falhas++;
    porVendedor.set(e.vendedor_id, x);
  }
  const motivo = <input name="motivo" placeholder="Motivo (obrigatório para recusar ou remover)" aria-label="Motivo" className="campo" />;
  return (
    <div className="space-y-4">
      <h1>Moderação</h1>
      <section className="card space-y-3">
        <h2>Verificações pendentes ({fila.data?.length ?? 0})</h2>
        {fila.data?.map((v) => {
          const l = [v.lojas].flat()[0];
          const a = [v.vendedores_autonomos].flat()[0];
          return (
            <form key={v.id} action={acao.decidirVendedor.bind(null, v.id)} className="space-y-2 rounded-2xl bg-fundo p-3">
              <p className="font-medium">{v.nome_publico} · {v.tipo} · {v.cidade}</p>
              <p className="text-sm">WhatsApp {fone(v.whatsapp)} · {l ? `CNPJ ${l.cnpj} · ${l.endereco} · resp. ${l.responsavel}` : `CPF ${a?.cpf}`}</p>
              {l?.fachada_path && <img src={fotoUrl(l.fachada_path)} alt="Fachada" className="h-32 rounded-xl" />}
              <p className="text-xs text-suave">Antes de aprovar, confirme o telefone e o documento.</p>
              {motivo}
              <div className="flex gap-2"><Botao name="decisao" value="sim">Aprovar</Botao><Botao name="decisao" value="nao" className="btn-2">Recusar</Botao></div>
            </form>
          );
        })}
      </section>
      <section className="card space-y-3">
        <h2>Denúncias ({denuncias.data?.length ?? 0})</h2>
        {denuncias.data?.map((d) => (
          <form key={d.id} action={acao.resolverDenuncia.bind(null, d.id)} className="space-y-2 rounded-2xl bg-fundo p-3">
            <p className="font-medium">{d.motivo} · {data(d.criado_em)}</p>
            <p className="text-sm">{d.detalhe}</p>
            <Link className="text-sm underline" href={`/anuncio/${d.anuncio_id}`}>Ver anúncio</Link>
            {motivo}
            <div className="flex gap-2"><Botao name="decisao" value="sim">Procede: remover anúncio</Botao><Botao name="decisao" value="nao" className="btn-2">Não procede</Botao></div>
          </form>
        ))}
      </section>
      <section className="card space-y-3">
        <h2>Preço abaixo da referência ({revisao.data?.length ?? 0})</h2>
        {revisao.data?.map((a) => (
          <form key={a.id} action={acao.moderarAnuncio.bind(null, a.id)} className="space-y-2 rounded-2xl bg-fundo p-3">
            <p className="font-medium">{a.marca} {a.modelo} {a.ano} · {dinheiro(a.preco)}</p>
            <div className="flex gap-2 overflow-x-auto">{a.fotos_anuncio.map((f) => <img key={f.path} src={fotoUrl(f.path)} alt="" className="h-20 rounded-lg" />)}</div>
            {motivo}
            <div className="flex gap-2"><Botao name="decisao" value="liberar">Liberar</Botao><Botao name="decisao" value="remover" className="btn-2">Remover</Botao></div>
          </form>
        ))}
        <details>
          <summary className="min-h-11 cursor-pointer text-sm font-medium">Cadastrar referência de preço (com fonte)</summary>
          <form action={acao.salvarReferencia} className="grid grid-cols-2 gap-2">
            {["marca", "modelo", "ano", "valor", "fonte"].map((n) => <label key={n} className="rotulo capitalize">{n}<input name={n} required className="campo" /></label>)}
            <div className="self-end"><Botao className="btn-2">Salvar</Botao></div>
          </form>
        </details>
      </section>
      <section className="card space-y-2">
        <h2>Vendedores aprovados</h2>
        {ativos.data?.map((v) => {
          const e = porVendedor.get(v.id);
          return (
            <details key={v.id}>
              <summary className="min-h-11 cursor-pointer">{v.nome_publico} · {v.tipo}{e && <span className="text-sm text-suave"> · envios recentes: {e.total}, falhas/bloqueios: {e.falhas}</span>}</summary>
              <form action={acao.banir.bind(null, v.id)} className="flex flex-wrap gap-2"><input name="motivo" required placeholder="Motivo do banimento" aria-label="Motivo do banimento" className="campo max-w-sm" /><Botao className="btn-2">Banir</Botao></form>
            </details>
          );
        })}
      </section>
      <section className="card"><h2>Últimas decisões</h2>{decisoes.data?.map((d) => <p key={d.id} className="text-sm">{data(d.criado_em)} · {d.alvo_tipo} · {d.decisao} {d.motivo && `· ${d.motivo}`}</p>)}</section>
    </div>
  );
}
