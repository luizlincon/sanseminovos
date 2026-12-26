import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { after } from "next/server";
import { cache } from "react";
import { denunciar, favoritar } from "@/app/acoes/publico";
import { TEXTO_CONSENTIMENTO } from "@/lib/textos";
import { iniciarChat } from "@/app/acoes/chat";
import Botao from "@/components/Botao";
import BotaoComparar from "@/components/BotaoComparar";
import { lerFicha } from "@/lib/ficha";
import { selo } from "@/components/CardAnuncio";
import Compartilhar from "@/components/Compartilhar";
import Contato from "@/components/Contato";
import Galeria from "@/components/Galeria";
import { dinheiro, fotoUrl, km, waLink } from "@/lib/formato";
import { usuario } from "@/lib/sessao";
import { publico, servico } from "@/lib/supabase/server";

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
  after(async () => { await servico().rpc("contar_visualizacao", { p_anuncio: a.id }); });
  const { sb, user } = await usuario();
  const favorito = user ? !!(await sb.from("favoritos").select("anuncio_id").eq("anuncio_id", a.id).maybeSingle()).data : false;
  const telefone = user ? ((await sb.from("usuarios").select("telefone").eq("id", user.id).single()).data?.telefone ?? "").replace(/^55/, "") : "";
  const titulo = `${a.marca} ${a.modelo} ${a.versao}`.trim();
  const fotos = [...a.fotos_anuncio].sort((x, y) => Number(y.capa) - Number(x.capa) || x.ordem - y.ordem).map((f) => fotoUrl(f.path));
  const v = a.vendedores;
  const dados = [["Ano", a.ano], ["Quilometragem", km(a.km)], ["Câmbio", { manual: "Manual", automatico: "Automático" }[a.cambio as "manual"] ?? "—"], ["Combustível", a.combustivel || "—"], ["Cidade", a.cidade]];
  return (
    <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[1.6fr_1fr] lg:grid-rows-[auto_1fr]">
      <div className="min-w-0"><Galeria fotos={fotos} titulo={titulo} /></div>
      <div className="order-3 space-y-6 lg:order-none lg:col-start-1 lg:row-start-2">
        <dl className="card grid grid-cols-2 gap-4 sm:grid-cols-3">
          {dados.map(([k, val]) => <div key={k}><dt className="text-sm text-suave">{k}</dt><dd className="font-medium first-letter:uppercase">{val}</dd></div>)}
        </dl>
        {a.descricao && <section className="card"><h2>Descrição do veículo</h2><p className="mt-2 whitespace-pre-line">{a.descricao}</p></section>}
      </div>
      <aside className="space-y-4 lg:col-start-2 lg:row-span-2 lg:row-start-1">
        <div className="card space-y-4">
          <div>
            <h1 className="text-2xl md:text-2xl">{titulo}</h1>
            <p className="mt-1 text-3xl font-semibold text-marca">{dinheiro(a.preco)}</p>
          </div>
          <Contato anuncio={a.id} consentimento={TEXTO_CONSENTIMENTO}
            link={waLink(v.whatsapp, `Olá! Vi o ${titulo} ${a.ano} no site (cód. ${a.codigo}). Ainda está disponível?`)} />
          <details>
            <summary className="btn-2 w-full list-none">Conversar pelo chat</summary>
            {user ? (
              <form action={iniciarChat.bind(null, a.id)} className="space-y-3 pt-3">
                <label className="rotulo">Mensagem<textarea name="texto" required maxLength={1000} rows={3} defaultValue={`Olá! O ${titulo} ${a.ano} ainda está disponível?`} className="campo" /></label>
                <label className="rotulo">Seu WhatsApp com DDD<input name="telefone" inputMode="tel" autoComplete="tel" defaultValue={telefone} required className="campo" /></label>
                <div className="grid grid-cols-2 gap-2">
                  <label className="rotulo">Pagamento<select name="pagamento" className="campo"><option value="">A combinar</option><option value="avista">À vista</option><option value="financiado">Financiado</option><option value="troca">Com troca</option></select></label>
                  <label className="rotulo">Orçamento (R$)<input name="orcamento" inputMode="decimal" className="campo" /></label>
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
          <div className="flex gap-2">
            <form action={favoritar.bind(null, a.id)}><Botao className="btn-2" aria-pressed={favorito}>{favorito ? "♥ Salvo" : "♡ Favoritar"}</Botao></form>
            <Compartilhar titulo={titulo} />
          </div>
        </div>
        <Link href={`/loja/${v.slug}`} className="card block">
          <p className="font-semibold">{v.nome_publico}</p>
          <p className="text-sm text-suave">{v.cidade}</p>
          <span className="selo mt-2">{selo(v)}</span>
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
    </div>
  );
}
