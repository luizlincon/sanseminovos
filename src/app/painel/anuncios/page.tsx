import Link from "next/link";
import { capa } from "@/components/CardAnuncio";
import { dinheiro, fotoUrl } from "@/lib/formato";
import { exigirVendedor } from "@/lib/sessao";

export default async function Meus() {
  const { sb, vendedor } = await exigirVendedor();
  const [{ data: itens }, { data: leads }] = await Promise.all([
    sb.from("anuncios").select("id, marca, modelo, ano, preco, status, em_revisao, visualizacoes, fotos_anuncio(path, capa, ordem)").eq("vendedor_id", vendedor.id).order("criado_em", { ascending: false }),
    sb.from("leads").select("anuncio_id, tipo").eq("vendedor_id", vendedor.id).limit(5000),
  ]);
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2"><h1>Meus anúncios</h1><Link href="/painel/anuncios/novo" className="btn-1">Anunciar</Link></div>
      {!itens?.length && <p className="card">Nenhum anúncio ainda. Publicar leva poucos minutos.</p>}
      {itens?.map((a) => {
        const f = capa(a.fotos_anuncio);
        const meus = leads?.filter((l) => l.anuncio_id === a.id) ?? [];
        return (
          <Link key={a.id} href={`/painel/anuncios/${a.id}`} className="card flex gap-4 p-3">
            <div className="h-20 w-28 shrink-0 overflow-hidden rounded-2xl bg-linha">{f && <img src={fotoUrl(f.path)} alt="" className="h-full w-full object-cover" />}</div>
            <div className="min-w-0">
              <p className="truncate font-medium">{a.marca} {a.modelo} {a.ano}</p>
              <p className="text-sm">{dinheiro(a.preco)} · <span className="selo">{a.em_revisao ? "em revisão" : a.status}</span></p>
              <p className="text-sm text-suave">{a.visualizacoes} visualizações · {meus.filter((l) => l.tipo === "whatsapp").length} cliques no WhatsApp · {meus.length} leads</p>
            </div>
          </Link>
        );
      })}
    </div>
  );
}
