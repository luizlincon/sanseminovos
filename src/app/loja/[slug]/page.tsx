import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { avaliar } from "@/app/acoes/publico";
import Botao from "@/components/Botao";
import CardAnuncio, { CAMPOS_CARD, selo, type Card } from "@/components/CardAnuncio";
import { data, fotoUrl, waLink } from "@/lib/formato";
import { publico } from "@/lib/supabase/server";

type P = { params: Promise<{ slug: string }> };
const ler = async (slug: string) =>
  (await publico().from("vendedores").select("id, tipo, nome_publico, slug, cidade, whatsapp, descricao, status, lojas(endereco, horario, fachada_path)").eq("slug", slug).maybeSingle()).data;

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const v = await ler((await params).slug);
  return v ? { title: `${v.nome_publico} — estoque em ${v.cidade}`, alternates: { canonical: `/loja/${v.slug}` } } : { title: "Perfil não encontrado" };
}

export default async function Perfil({ params }: P) {
  const v = await ler((await params).slug);
  if (!v) notFound();
  const sb = publico();
  const [{ data: itens }, { data: notas }] = await Promise.all([
    sb.from("anuncios").select(CAMPOS_CARD).eq("vendedor_id", v.id).eq("status", "ativo").order("publicado_em", { ascending: false }),
    sb.from("avaliacoes").select("id, autor, nota, comentario, criado_em").eq("vendedor_id", v.id).order("criado_em", { ascending: false }).limit(20),
  ]);
  const loja = ([v.lojas].flat()[0] ?? null) as { endereco: string; horario: string; fachada_path: string | null } | null;
  const media = notas?.length ? (notas.reduce((s, n) => s + n.nota, 0) / notas.length).toFixed(1) : null;
  return (
    <div className="space-y-6">
      <section className="card space-y-2">
        {loja?.fachada_path && <img src={fotoUrl(loja.fachada_path)} alt={`Fachada de ${v.nome_publico}`} className="mb-3 max-h-64 w-full rounded-2xl object-cover" />}
        <h1>{v.nome_publico}</h1>
        <span className="selo">{selo(v)}</span>
        <p className="text-suave">{v.cidade}{loja && <> · {loja.endereco}</>}</p>
        {loja?.horario && <p className="text-suave">Horário: {loja.horario}</p>}
        {v.descricao && <p>{v.descricao}</p>}
        {media && <p>★ {media} ({notas!.length})</p>}
        <a href={waLink(v.whatsapp, `Olá! Vi o perfil de ${v.nome_publico}.`)} target="_blank" rel="noopener noreferrer" className="btn-1">Chamar no WhatsApp</a>
      </section>
      <h2>{itens?.length ?? 0} {itens?.length === 1 ? "veículo" : "veículos"} no estoque</h2>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{((itens ?? []) as unknown as Card[]).map((a) => <CardAnuncio key={a.id} a={a} />)}</div>
      <section className="card space-y-3">
        <h2>Avaliações</h2>
        {!notas?.length && <p className="text-suave">Ainda sem avaliações.</p>}
        {notas?.map((n) => <p key={n.id}><strong>{"★".repeat(n.nota)}</strong> {n.comentario} <span className="text-sm text-suave">— {n.autor}, {data(n.criado_em)}</span></p>)}
        <details>
          <summary className="min-h-11 cursor-pointer text-sm font-medium">Avaliar (para quem já entrou em contato, com conta)</summary>
          <form action={avaliar.bind(null, v.id, v.slug)} className="space-y-3">
            <label className="rotulo">Nota<select name="nota" className="campo">{[5, 4, 3, 2, 1].map((n) => <option key={n}>{n}</option>)}</select></label>
            <label className="rotulo">Comentário<textarea name="comentario" maxLength={500} className="campo" /></label>
            <Botao className="btn-2">Enviar</Botao>
          </form>
        </details>
      </section>
    </div>
  );
}
