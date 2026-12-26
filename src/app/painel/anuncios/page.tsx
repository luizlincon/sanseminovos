import Link from "next/link";
import { abaixoFipe, capa } from "@/components/CardAnuncio";
import { mudarStatus } from "@/app/acoes/vendedor";
import Botao from "@/components/Botao";
import { dinheiro, fotoUrl } from "@/lib/formato";
import { exigirVendedor } from "@/lib/sessao";
import { qualidade } from "@/lib/qualidade";

export default async function Meus() {
  const { sb, vendedor } = await exigirVendedor();
  const [{ data: itens }, { data: leads }, { data: favs }] = await Promise.all([
    sb.from("anuncios").select("id, tipo, marca, modelo, versao, ano, km, preco, cidade, cambio, combustivel, descricao, ficha, fipe_valor, status, em_revisao, visualizacoes, ta_bonito, fotos_anuncio(path, capa, ordem)").eq("vendedor_id", vendedor.id).order("criado_em", { ascending: false }),
    sb.from("leads").select("anuncio_id, tipo").eq("vendedor_id", vendedor.id).limit(5000),
    sb.rpc("contagem_favoritos"),
  ]);
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2"><h1>Meus anúncios</h1><Link href="/painel/anuncios/novo" className="btn-1">Anunciar</Link></div>
      {!itens?.length && <p className="card">Nenhum anúncio ainda. Anuncie o primeiro veículo com foto real do pátio: leva poucos minutos e já aparece na vitrine depois da verificação.</p>}
      {itens?.map((a) => {
        const f = capa(a.fotos_anuncio);
        const meus = leads?.filter((l) => l.anuncio_id === a.id) ?? [];
        const pct = abaixoFipe(a);
        const q = qualidade({ ...a, total_fotos: a.fotos_anuncio.length });
        return (
          <article key={a.id} className="card p-3">
            <div className="flex gap-4">
              <Link href={`/painel/anuncios/${a.id}`} className="relative h-24 w-32 shrink-0 overflow-hidden rounded-2xl bg-linha">
                {f ? <img src={fotoUrl(f.path)} alt="" className="h-full w-full object-cover" /> : <span className="grid h-full place-items-center px-2 text-center text-xs text-suave">Sem foto</span>}
                {pct && <span className="adesivo absolute bottom-1.5 left-1.5 text-[10px]">−{pct}% FIPE</span>}
              </Link>
              <div className="min-w-0 flex-1">
                <Link href={`/painel/anuncios/${a.id}`} className="block min-h-11">
                  <p className="truncate font-bold">{a.marca} {a.modelo} {a.versao} {a.ano}</p>
                  <p className="preco text-xl">{dinheiro(a.preco)} <span className="selo align-middle">{a.em_revisao ? "em revisão" : a.status}</span></p>
                  <p className="text-sm"><span className="selo">qualidade {q.nota}/100 · {q.faixa}</span>{q.acoes[0] && <span className="text-suave"> {q.acoes[0]}</span>}</p>
                  <p className="text-sm text-suave">{a.visualizacoes} visitas · 👌🏼 {a.ta_bonito ?? 0} tá bonito · {Number((favs as { anuncio_id: string; total: number }[] | null)?.find((x) => x.anuncio_id === a.id)?.total ?? 0)} favoritos · {meus.filter((l) => l.tipo === "whatsapp").length} cliques no WhatsApp · {meus.length} leads</p>
                </Link>
              </div>
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              <Link href={`/painel/anuncios/${a.id}`} className="chip">Editar</Link>
              {a.status === "ativo" && <form action={mudarStatus.bind(null, a.id, "pausado", "/painel/anuncios")}><Botao className="chip">Pausar</Botao></form>}
              {a.status === "pausado" && <form action={mudarStatus.bind(null, a.id, "ativo", "/painel/anuncios")}><Botao className="chip">Voltar a anunciar</Botao></form>}
              {(a.status === "ativo" || a.status === "pausado") && <form action={mudarStatus.bind(null, a.id, "vendido", "/painel/anuncios")}><Botao className="chip">Marcar vendido</Botao></form>}
              {a.status === "vendido" && <form action={mudarStatus.bind(null, a.id, "ativo", "/painel/anuncios")}><Botao className="chip">Republicar</Botao></form>}
            </div>
          </article>
        );
      })}
    </div>
  );
}
