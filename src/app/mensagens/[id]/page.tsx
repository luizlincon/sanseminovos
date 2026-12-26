import Link from "next/link";
import { notFound } from "next/navigation";
import Atualizar from "@/components/Atualizar";
import CaixaChat from "@/components/CaixaChat";
import { dataHora, waLink } from "@/lib/formato";
import { exigirLogin } from "@/lib/sessao";

export const metadata = { title: "Conversa", robots: { index: false } };

export default async function Conversa({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { sb, user } = await exigirLogin();
  const { data: c } = await sb.from("conversas").select("*, vendedores(nome_publico, slug, whatsapp), anuncios(id, marca, modelo, ano)").eq("id", id).maybeSingle();
  if (!c) notFound();
  const { data: msgs } = await sb.from("mensagens").select("id, texto, de_vendedor, automatica, criado_em").eq("conversa_id", id).order("id", { ascending: false }).limit(200);
  const sou = c.comprador_id === user.id;
  await sb.rpc("marcar_lida", { p_conversa: id });
  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <Atualizar />
      <div className="card space-y-2 p-4">
        <h1 className="text-xl md:text-xl">{sou ? c.vendedores.nome_publico : c.comprador_nome}</h1>
        {c.anuncios && <Link className="block text-sm underline" href={sou ? `/anuncio/${c.anuncios.id}` : `/painel/anuncios/${c.anuncios.id}`}>{c.anuncios.marca} {c.anuncios.modelo} {c.anuncios.ano}</Link>}
        <div className="flex flex-wrap gap-2">
          {sou ? <a className="btn-2" href={waLink(c.vendedores.whatsapp, "Olá! Estamos conversando pelo chat do site.")} target="_blank" rel="noopener noreferrer">Ir para o WhatsApp</a>
            : c.cliente_id && <Link className="btn-2" href={`/painel/crm/${c.cliente_id}`}>Ver ficha do cliente</Link>}
        </div>
      </div>
      <p className="rounded-2xl bg-amber-50 p-3 text-sm text-amber-900">Não envie senhas, códigos nem sinal antes de ver o veículo.</p>
      <ol className="space-y-2" aria-live="polite">
        {[...(msgs ?? [])].reverse().map((m) => {
          const minha = m.de_vendedor !== sou;
          return (
            <li key={m.id} className={`max-w-[85%] rounded-3xl px-4 py-2 ${minha ? "ml-auto bg-tinta text-white" : "bg-white"}`}>
              <p className="whitespace-pre-line break-words">{m.texto}</p>
              <p className={`text-xs ${minha ? "text-white/70" : "text-suave"}`}>{m.automatica && "Resposta automática · "}{dataHora(m.criado_em)}</p>
            </li>
          );
        })}
      </ol>
      <CaixaChat conversa={id} total={msgs?.length ?? 0} rapidas={sou
        ? ["Ainda está disponível?", "Aceita troca?", "Qual o menor preço à vista?", "Posso ver o carro hoje?"]
        : ["Está disponível, pode vir ver.", "Aceito troca, me manda foto e ano do seu.", "Consigo financiar com entrada. Quer que eu simule?", "Que horário fica bom para você passar na loja?"]} />
    </div>
  );
}
