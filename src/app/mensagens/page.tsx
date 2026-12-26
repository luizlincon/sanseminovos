import Link from "next/link";
import Atualizar from "@/components/Atualizar";
import { dataHora } from "@/lib/formato";
import { exigirLogin } from "@/lib/sessao";

export const metadata = { title: "Chat", robots: { index: false } };

export default async function Conversas() {
  const { sb, user } = await exigirLogin();
  const { data } = await sb.from("conversas").select("*, vendedores(nome_publico), anuncios(marca, modelo, ano), mensagens(texto, id)")
    .order("ultima_em", { ascending: false }).order("id", { referencedTable: "mensagens", ascending: false }).limit(1, { referencedTable: "mensagens" }).limit(100);
  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <Atualizar segundos={10} />
      <div className="flex items-center justify-between gap-2"><h1>Chat</h1><Link href="/visitas" className="btn-2">Minhas visitas</Link></div>
      {!data?.length && <p className="card">Nenhuma conversa ainda. <Link href="/" className="underline">Ver anúncios</Link></p>}
      {data?.map((c) => {
        const sou = c.comprador_id === user.id;
        const lida = sou ? c.lida_comprador_em : c.lida_vendedor_em;
        const nova = c.ultima_de_vendedor === sou && (!lida || lida < c.ultima_em);
        return (
          <Link key={c.id} href={`/mensagens/${c.id}`} className={`card block p-4 ${nova ? "border-marca" : ""}`}>
            <p className="flex justify-between gap-2 font-medium"><span className="truncate">{sou ? c.vendedores?.nome_publico : c.comprador_nome}</span>{nova && <span className="selo shrink-0 bg-marca text-white">Nova</span>}</p>
            <p className="truncate text-sm text-suave">{c.anuncios ? `${c.anuncios.marca} ${c.anuncios.modelo} ${c.anuncios.ano}` : "Anúncio indisponível"} · {dataHora(c.ultima_em)}</p>
            <p className="truncate text-sm">{c.mensagens?.[0]?.texto}</p>
          </Link>
        );
      })}
    </div>
  );
}
