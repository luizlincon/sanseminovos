import Rastro from "@/components/Rastro";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { avaliar } from "@/app/acoes/publico";
import Botao from "@/components/Botao";
import CardAnuncio, { CAMPOS_CARD, selo, type Card } from "@/components/CardAnuncio";
import Compartilhar from "@/components/Compartilhar";
import { data, fotoUrl, waLink } from "@/lib/formato";
import { publico } from "@/lib/supabase/server";
import { marcarTaBonito } from "@/lib/sessao";

type P = { params: Promise<{ slug: string }>; searchParams: Promise<{ q?: string; tipo?: string; ordem?: string }> };
const ler = async (slug: string) =>
  (await publico().from("vendedores").select("id, tipo, nome_publico, slug, cidade, whatsapp, descricao, status, logo_path, capa_path, lojas(endereco, horario, fachada_path)").eq("slug", slug).maybeSingle()).data;

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const v = await ler((await params).slug);
  if (!v) return { title: "Perfil não encontrado" };
  const img = v.capa_path ?? v.logo_path;
  return { title: `${v.nome_publico} — estoque em ${v.cidade}`, alternates: { canonical: `/${v.slug}` }, openGraph: { title: v.nome_publico, images: img ? [fotoUrl(img)] : [] } };
}

export default async function Perfil({ params, searchParams }: P) {
  const v = await ler((await params).slug);
  if (!v) notFound();
  const f = await searchParams;
  const sb = publico();
  const [{ data: itens }, { data: notas }] = await Promise.all([
    sb.from("anuncios").select(CAMPOS_CARD).eq("vendedor_id", v.id).eq("status", "ativo").order("publicado_em", { ascending: false }).limit(500),
    sb.from("avaliacoes").select("id, autor, nota, comentario, criado_em").eq("vendedor_id", v.id).order("criado_em", { ascending: false }).limit(100),
  ]);
  const norm = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const todos = (itens ?? []) as unknown as Card[];
  const marcados = await marcarTaBonito(todos);
  const lista = marcados.itens.filter((a) => (!f.tipo || a.tipo === f.tipo) && (!f.q || norm(`${a.marca} ${a.modelo} ${a.versao} ${a.ano}`).includes(norm(f.q))));
  if (f.ordem === "menor") lista.sort((a, b) => Number(a.preco) - Number(b.preco));
  if (f.ordem === "maior") lista.sort((a, b) => Number(b.preco) - Number(a.preco));
  const loja = ([v.lojas].flat()[0] ?? null) as { endereco: string; horario: string; fachada_path: string | null } | null;
  const capa = v.capa_path ?? loja?.fachada_path;
  const media = notas?.length ? (notas.reduce((s, n) => s + n.nota, 0) / notas.length).toFixed(1) : null;
  return (
    <div className="space-y-5">
      <section className="card overflow-hidden p-0">
        {capa && <img src={fotoUrl(capa)} alt={`Capa de ${v.nome_publico}`} className="aspect-[3/1] max-h-72 w-full object-cover" />}
        <div className="space-y-2 p-5">
          {v.logo_path && <img src={fotoUrl(v.logo_path)} alt={`Logo de ${v.nome_publico}`} className="size-20 rounded-full border border-linha object-cover" />}
          <h1>{v.nome_publico}</h1>
          <span className={v.status === "aprovado" ? "selo-verificado" : "selo"}>{selo(v)}</span>
          <p className="text-suave">{v.cidade}{loja && <> · {loja.endereco}</>}</p>
          {loja?.horario && <p className="text-suave">Horário: {loja.horario}</p>}
          {v.descricao && <p className="whitespace-pre-line">{v.descricao}</p>}
          {media && <p>★ {media} ({notas!.length})</p>}
          <div className="flex flex-wrap gap-2">
            <a href={waLink(v.whatsapp, `Olá! Vi a loja ${v.nome_publico} no site.`)} target="_blank" rel="noopener noreferrer" className="btn-zap">Chamar no WhatsApp</a>
            <Compartilhar titulo={v.nome_publico} />
          </div>
        </div>
      </section>
      <form className="grid grid-cols-2 gap-2 sm:flex">
        <input name="q" defaultValue={f.q} placeholder="Buscar nesta loja" aria-label="Buscar nesta loja" className="campo col-span-2 mt-0 rounded-full" />
        <select name="tipo" defaultValue={f.tipo ?? ""} aria-label="Tipo" className="campo mt-0 rounded-full"><option value="">Carros e motos</option><option value="carro">Carros</option><option value="moto">Motos</option></select>
        <select name="ordem" defaultValue={f.ordem ?? ""} aria-label="Ordem" className="campo mt-0 rounded-full"><option value="">Recentes</option><option value="menor">Menor preço</option><option value="maior">Maior preço</option></select>
        <button className="btn-2 col-span-2">Filtrar</button>
      </form>
      <h2>{lista.length} {lista.length === 1 ? "veículo" : "veículos"} no estoque</h2>
      {!lista.length && todos.length > 0 && <p className="card">Nada com esse filtro. <Link href={`/${v.slug}`} className="underline">Ver todo o estoque</Link></p>}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 2xl:grid-cols-4">{lista.map((a) => <CardAnuncio key={a.id} a={a} logado={marcados.logado} />)}</div>
      <section className="card space-y-3">
        <h2>Avaliações</h2>
        {!notas?.length && <p className="text-suave">Ainda sem avaliações.</p>}
        {notas?.map((n) => <p key={n.id}><strong>{"★".repeat(n.nota)}</strong> {n.comentario} <span className="text-sm text-suave">— {n.autor}, {data(n.criado_em)}</span></p>)}
        <details>
          <summary className="text-sm font-medium">Avaliar (para quem já entrou em contato, com conta)</summary>
          <form action={avaliar.bind(null, v.id, v.slug)} className="space-y-3">
            <label className="rotulo">Nota<select name="nota" className="campo">{[5, 4, 3, 2, 1].map((n) => <option key={n}>{n}</option>)}</select></label>
            <label className="rotulo">Comentário<textarea name="comentario" maxLength={500} className="campo" /></label>
            <Botao className="btn-2">Enviar avaliação</Botao>
          </form>
        </details>
      </section>
    </div>
  );
}
