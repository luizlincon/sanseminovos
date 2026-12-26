import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { denunciar, favoritar } from "@/app/acoes/publico";
import { TEXTO_CONSENTIMENTO } from "@/lib/textos";
import { iniciarChat } from "@/app/acoes/chat";
import { agendarVisita } from "@/app/acoes/visitas";
import QuandoVisita from "@/components/QuandoVisita";
import Botao from "@/components/Botao";
import BotaoComparar from "@/components/BotaoComparar";
import { lerFicha } from "@/lib/ficha";
import CardAnuncio, { CAMPOS_CARD, selo, type Card } from "@/components/CardAnuncio";
import Compartilhar from "@/components/Compartilhar";
import Contato from "@/components/Contato";
import Rastro from "@/components/Rastro";
import Galeria from "@/components/Galeria";
import { data, dinheiro, fotoUrl, km, waLink } from "@/lib/formato";
import { marcarTaBonito, usuario } from "@/lib/sessao";
import BotaoTaBonito from "@/components/BotaoTaBonito";
import { publico } from "@/lib/supabase/server";
import Mascara from "@/components/Mascara";
import { parecidos as ranquearParecidos } from "@/lib/similares";

const ler = cache(async (id: string) => {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const { data } = await publico().from("anuncios")
    .select("*, vendedores!inner(nome_publico, slug, tipo, status, whatsapp, cidade), fotos_anuncio(path, capa, ordem)")
    .eq("id", id).eq("status", "ativo").maybeSingle();
  return data;
});
type P = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const a = await ler((await params).id);
  if (!a) return { title: "Anúncio indisponível", robots: { index: false } };
  const title = `${a.marca} ${a.modelo} ${a.ano} por ${dinheiro(a.preco)} em ${a.cidade}`;
  const foto = [...a.fotos_anuncio].sort((x, y) => Number(y.capa) - Number(x.capa))[0];
  return { title, description: `${km(a.km)} · ${a.vendedores.nome_publico}`, alternates: { canonical: `/anuncio/${a.id}` }, openGraph: { title, images: foto ? [fotoUrl(foto.path)] : [] } };
}

export default async function Anuncio({ params }: P) {
  const { id } = await params;
  const a = await ler(id);
  if (!a) notFound();
  const { sb, user } = await usuario();
  const favorito = user ? !!(await sb.from("favoritos").select("anuncio_id").eq("anuncio_id", a.id).maybeSingle()).data : false;
  const bonitoMeu = user ? !!(await sb.from("ta_bonito").select("anuncio_id").eq("anuncio_id", a.id).maybeSingle()).data : false;
  const telefone = user ? ((await sb.from("usuarios").select("telefone").eq("id", user.id).single()).data?.telefone ?? "").replace(/^55/, "") : "";
  const titulo = `${a.marca} ${a.modelo} ${a.versao}`.trim();
  const fotos = [...a.fotos_anuncio].sort((x, y) => Number(y.capa) - Number(x.capa) || x.ordem - y.ordem).map((f) => fotoUrl(f.path));
  const v = a.vendedores;
  const dados = [["Ano", a.ano], ["Quilometragem", km(a.km)], ["Câmbio", { manual: "Manual", automatico: "Automático" }[a.cambio as "manual"] ?? "—"], ["Combustível", a.combustivel || "—"], ["Cidade", a.cidade]];
  const f = lerFicha(a.ficha);
  const pub = publico();
  const [{ data: outros }, { data: similares }] = await Promise.all([
    pub.from("anuncios").select(CAMPOS_CARD).eq("vendedor_id", a.vendedor_id).eq("status", "ativo").neq("id", a.id).order("publicado_em", { ascending: false }).limit(4),
    pub.from("anuncios").select(CAMPOS_CARD).eq("status", "ativo").eq("tipo", a.tipo).neq("id", a.id)
      .gte("preco", Number(a.preco) * 0.7).lte("preco", Number(a.preco) * 1.3)
      .order("publicado_em", { ascending: false }).limit(50),
  ]);
  const outrosIds = new Set((outros ?? []).map((x) => x.id));
  const parecidosBrutos = ranquearParecidos([a], ((similares ?? []) as unknown as Card[]).filter((x) => !outrosIds.has(x.id)), 4).map((x) => x.item);
  const marcadosOutros = await marcarTaBonito((outros ?? []) as unknown as Card[]);
  const marcadosParecidos = await marcarTaBonito(parecidosBrutos);
  const parecidos = marcadosParecidos.itens;
  const { data: historico } = await pub.from("historico_precos")
    .select("preco_anterior, preco_novo, criado_em").eq("anuncio_id", a.id)
    .order("criado_em", { ascending: false }).limit(12);
  const mudancas = (historico ?? []).filter((h) => h.preco_anterior != null);
  const fipe = Number(a.fipe_valor ?? 0);
  const diffFipe = fipe ? Math.round((Number(a.preco) / fipe - 1) * 100) : null;
  const posFipe = diffFipe == null ? 50 : Math.min(96, Math.max(4, 50 + diffFipe * 2));
  const moto = a.tipo === "moto";
  dados.push(...([["Tipo de veículo", f.carroceria], ["Cor", f.cor], ["Portas", moto ? undefined : f.portas], ["Direção", f.direcao], ["Motor", f.motor],
    ["Potência", f.potencia_cv && `${f.potencia_cv} cv`], ["Cilindrada", f.cilindrada && `${f.cilindrada} cc`], ["Final da placa", f.final_placa], ["Kit GNV", f.gnv]] as [string, string | number | undefined][])
    .filter((x): x is [string, string | number] => x[1] !== undefined && x[1] !== ""));
  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[1.6fr_1fr] lg:grid-rows-[auto_1fr]">
      <div className="min-w-0"><Rastro anuncio={a.id} /><Galeria fotos={fotos} titulo={titulo} /></div>
      <div className="order-3 space-y-6 lg:order-none lg:col-start-1 lg:row-start-2">
        <dl className="card grid grid-cols-2 gap-4 sm:grid-cols-3">
          {dados.map(([k, val]) => <div key={k}><dt className="text-sm text-suave">{k}</dt><dd className="font-medium first-letter:uppercase">{val}</dd></div>)}
        </dl>
        {([["Opcionais", f.itens], ["Situação do veículo", f.extras]] as const).map(([titulo, lista]) => !!lista?.length && (
          <section key={titulo} className="card"><h2>{titulo}</h2><ul className="mt-2 grid gap-2 sm:grid-cols-2">{lista.map((i) => <li key={i}>✓ {i}</li>)}</ul></section>
        ))}
        {a.descricao && <section className="card"><h2>Descrição do veículo</h2><p className="mt-2 whitespace-pre-line">{a.descricao}</p></section>}
        {!!mudancas.length && (
          <section className="card">
            <h2>Histórico de preço</h2>
            <ul className="mt-2 space-y-1.5">
              {mudancas.map((h, i) => {
                const baixou = Number(h.preco_novo) < Number(h.preco_anterior);
                return (
                  <li key={i} className="flex flex-wrap items-baseline justify-between gap-2 rounded-2xl bg-fundo px-3 py-2 text-sm">
                    <span>{data(h.criado_em)} · {baixou ? "baixou" : "subiu"} de {dinheiro(h.preco_anterior)} para <strong>{dinheiro(h.preco_novo)}</strong></span>
                    {baixou && <span className="adesivo text-[10px]">−{dinheiro(Number(h.preco_anterior) - Number(h.preco_novo))}</span>}
                  </li>
                );
              })}
            </ul>
            <p className="mt-2 text-xs text-suave">Preço atual: {dinheiro(a.preco)}. Favorite o anúncio para ser avisado se baixar de novo.</p>
          </section>
        )}
      </div>
      <aside className="space-y-4 lg:sticky lg:top-20 lg:col-start-2 lg:row-span-2 lg:row-start-1">
        <div className="card space-y-4">
          <div>
            <h1 className="text-2xl md:text-2xl">{titulo}</h1>
            <p className="preco mt-1 text-4xl">{dinheiro(a.preco)}</p>
            <p className="mt-1 text-sm text-suave">{a.ano} · {km(a.km)} · {a.cidade}</p>
            {!!f.extras?.length && <p className="mt-2 flex flex-wrap gap-1.5">{f.extras.map((e) => <span key={e} className="selo">{e}</span>)}</p>}
          </div>
          {diffFipe != null && (
            <div className="rounded-2xl bg-fundo p-4">
              <p className="flex flex-wrap items-baseline justify-between gap-2">
                <strong>Preço vs. FIPE</strong>
                <span className={diffFipe < -3 ? "adesivo" : "selo"}>
                  {diffFipe < -3 ? `Abaixo da FIPE ${diffFipe}%` : diffFipe > 3 ? `Acima da FIPE +${diffFipe}%` : "Na média da FIPE"}
                </span>
              </p>
              <div className="relative mt-3 h-2.5 rounded-full bg-linha" role="img" aria-label={`Anúncio ${dinheiro(a.preco)}, FIPE ${dinheiro(fipe)}`}>
                <span className="absolute top-1/2 h-5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded bg-tinta" style={{ left: `${posFipe}%` }} />
                <span className="absolute top-1/2 left-1/2 h-3.5 w-0.5 -translate-x-1/2 -translate-y-1/2 bg-suave" />
              </div>
              <p className="mt-2 flex justify-between text-xs text-suave"><span>Abaixo</span><span>FIPE {dinheiro(fipe)}{a.fipe_mes ? ` · ${a.fipe_mes}` : ""}</span><span>Acima</span></p>
              <p className="mt-1 text-xs text-suave">Conta: ({dinheiro(a.preco)} − {dinheiro(fipe)}) ÷ {dinheiro(fipe)} = {diffFipe > 0 ? "+" : ""}{diffFipe}%.</p>
            </div>
          )}
          <Contato anuncio={a.id} consentimento={TEXTO_CONSENTIMENTO}
            link={waLink(v.whatsapp, `Olá! Vi o ${titulo} ${a.ano} no site (cód. ${a.codigo}). Ainda está disponível?`)} />
          {v.tipo === "loja" && v.status === "aprovado" && (
            <details>
              <summary className="btn-2 w-full list-none">Agendar visita na loja</summary>
              {user ? (
                <form action={agendarVisita.bind(null, a.id)} className="space-y-3 pt-3">
                  <QuandoVisita />
                  <label className="rotulo">Seu WhatsApp com DDD<Mascara tipo="telefone" name="telefone" autoComplete="tel" defaultValue={telefone} required /></label>
                  <label className="rotulo">Observação (opcional)<input name="obs" maxLength={300} className="campo" /></label>
                  <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" name="consentiu" className="size-5 shrink-0" />{TEXTO_CONSENTIMENTO}</label>
                  <Botao className="btn-1 w-full">Pedir visita</Botao>
                  <p className="text-xs text-suave">De segunda a sábado, das 8h às 18h. A loja confirma o horário.</p>
                </form>
              ) : (
                <p className="pt-3 text-sm"><Link className="underline" href={`/entrar?volta=/anuncio/${a.id}`}>Entre ou crie sua conta</Link> para agendar.</p>
              )}
            </details>
          )}
          <details id="chat" className="scroll-mt-24">
            <summary className="btn-2 w-full list-none">Conversar pelo chat</summary>
            {user ? (
              <form action={iniciarChat.bind(null, a.id)} className="space-y-3 pt-3">
                <label className="rotulo">Mensagem<textarea name="texto" required maxLength={1000} rows={3} defaultValue={`Olá! O ${titulo} ${a.ano} ainda está disponível?`} className="campo" /></label>
                <label className="rotulo">Seu WhatsApp com DDD<Mascara tipo="telefone" name="telefone" autoComplete="tel" defaultValue={telefone} required /></label>
                <div className="grid grid-cols-2 gap-2">
                  <label className="rotulo">Pagamento<select name="pagamento" className="campo"><option value="">A combinar</option><option value="avista">À vista</option><option value="financiado">Financiado</option><option value="troca">Com troca</option></select></label>
                  <label className="rotulo">Orçamento (R$)<Mascara tipo="dinheiro" name="orcamento" /></label>
                </div>
                <label className="rotulo">Carro na troca (se tiver)<input name="troca" maxLength={80} className="campo" /></label>
                <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" name="consentiu" className="size-5 shrink-0" />{TEXTO_CONSENTIMENTO}</label>
                <Botao className="btn-1 w-full">Enviar mensagem</Botao>
              </form>
            ) : (
              <p className="pt-3 text-sm"><Link className="underline" href={`/entrar?volta=/anuncio/${a.id}`}>Entre ou crie sua conta</Link> para conversar pelo chat.</p>
            )}
          </details>
          <BotaoComparar id={a.id} tipo={a.tipo} nome={`${titulo} ${a.ano}`} />
          <Link href={`/financiamento?valor=${Math.round(Number(a.preco))}`} className="btn-2 w-full">Calcular parcelas</Link>
          <div className="grid grid-cols-2 gap-2 [&>*:first-child]:col-span-2 [&_button]:w-full [&_button]:whitespace-nowrap [&_button]:px-2">
            <BotaoTaBonito id={a.id} total={a.ta_bonito ?? 0} ativo={bonitoMeu} logado={!!user} nome={titulo} grande />
            <form action={favoritar.bind(null, a.id)}><Botao className="btn-2" aria-pressed={favorito}>{favorito ? "♥ Salvo" : "♡ Favoritar"}</Botao></form>
            <span data-evento="compartilhar"><Compartilhar titulo={titulo} /></span>
          </div>
        </div>
        <Link href={`/${v.slug}`} className="card block" data-loja>
          <p className="font-semibold">{v.nome_publico}</p>
          <p className="text-sm text-suave">{v.cidade}</p>
          <span className={`${v.status === "aprovado" ? "selo-verificado" : "selo"} mt-2`}>{selo(v)}</span>
        </Link>
        <p className="rounded-2xl bg-amber-50 p-4 text-sm text-amber-900"><strong>Nunca pague sinal sem ver o veículo.</strong> Confira documento e procedência antes de fechar.</p>
        <details className="text-sm">
          <summary className="min-h-11 cursor-pointer text-suave">Denunciar anúncio</summary>
          <form action={denunciar.bind(null, a.id)} className="card mt-2 space-y-3">
            <label className="rotulo">Motivo
              <select name="motivo" className="campo">{["Suspeita de golpe", "Veículo não existe", "Fotos de outro veículo", "Preço enganoso", "Já foi vendido", "Outro"].map((m) => <option key={m}>{m}</option>)}</select>
            </label>
            <label className="rotulo">Detalhe (opcional)<textarea name="detalhe" maxLength={1000} className="campo" /></label>
            <Botao className="btn-2">Enviar denúncia</Botao>
          </form>
        </details>
      </aside>
      {(!!outros?.length || !!parecidos.length) && (
        <div className="order-4 space-y-6 lg:col-span-2">
          {!!outros?.length && (
            <section>
              <h2 className="mb-3">Outros veículos de {v.nome_publico}</h2>
              <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">{marcadosOutros.itens.map((x) => <CardAnuncio key={x.id} a={x} logado={marcadosOutros.logado} />)}</div>
            </section>
          )}
          {!!parecidos.length && (
            <section>
              <h2 className="mb-3">Parecidos no preço</h2>
              <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">{parecidos.map((x) => <CardAnuncio key={x.id} a={x} logado={marcadosParecidos.logado} />)}</div>
            </section>
          )}
        </div>
      )}
      {/* barra de contato do celular: só canais que existem */}
      <nav aria-label="Contato rápido" className="fixed inset-x-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-30 flex gap-2 rounded-full border border-linha bg-papel/95 p-1.5 shadow-[0_8px_24px_rgba(60,45,20,.22)] backdrop-blur lg:hidden">
        <a className="btn-zap flex-1 px-3" target="_blank" rel="noopener noreferrer"
          href={waLink(v.whatsapp, `Olá! Vi o ${titulo} ${a.ano} no site (cód. ${a.codigo}). Ainda está disponível?`)}>WhatsApp</a>
        <a className="btn-2 flex-1 px-3" href="#chat">Chat</a>
        <a className="btn-2 flex-1 px-3" href={`tel:+${String(v.whatsapp).replace(/\D/g, "")}`}>Ligar</a>
      </nav>
    </div>
  );
}
