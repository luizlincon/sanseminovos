import Link from "next/link";
import { notFound } from "next/navigation";
import { acaoFoto, mudarStatus, salvarAnuncio, salvarDescricao } from "@/app/acoes/vendedor";
import Botao from "@/components/Botao";
import CampoDescricao from "@/components/CampoDescricao";
import Compartilhar from "@/components/Compartilhar";
import EnviarFotos from "@/components/EnviarFotos";
import FichaTecnica from "@/components/FichaTecnica";
import FormAnuncio from "@/components/FormAnuncio";
import { fotoUrl } from "@/lib/formato";
import { exigirVendedor } from "@/lib/sessao";

export default async function Editar({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { sb, vendedor } = await exigirVendedor();
  const { data: a } = await sb.from("anuncios").select("*, fotos_anuncio(id, path, ordem, capa)").eq("id", id).eq("vendedor_id", vendedor.id).maybeSingle();
  if (!a) notFound();
  const fotos = [...a.fotos_anuncio].sort((x, y) => x.ordem - y.ordem);
  const status = (s: "ativo" | "pausado" | "vendido", t: string, cls = "btn-2") => <form action={mudarStatus.bind(null, a.id, s, undefined)}><Botao className={cls}>{t}</Botao></form>;
  return (
    <div className="mx-auto max-w-3xl space-y-4">
      <h1 className="text-2xl">{a.marca} {a.modelo} {a.ano}</h1>
      <p><span className="selo">{a.status}</span> {a.em_revisao && <span className="selo">aguardando revisão de preço</span>}</p>
      {a.status !== "removido" && (
        <div className="flex flex-wrap gap-2">
          {a.status === "rascunho" && status("ativo", "Publicar", "btn-1")}
          {a.status === "ativo" && status("pausado", "Pausar")}
          {a.status === "pausado" && status("ativo", "Reativar", "btn-1")}
          {a.status === "vendido" && status("ativo", "Republicar", "btn-1")}
          {(a.status === "ativo" || a.status === "pausado") && status("vendido", "Marcar como vendido")}
          {a.status === "ativo" && !a.em_revisao && <><Link href={`/anuncio/${a.id}`} className="btn-2">Ver no site</Link><Compartilhar titulo={`${a.marca} ${a.modelo} ${a.ano}`} url={`/anuncio/${a.id}`} /></>}
        </div>
      )}
      <section className="card space-y-3">
        <h2>Fotos ({fotos.length})</h2>
        <p className="text-sm text-suave">Mínimo de 3 fotos reais, com pelo menos 800x600. Sugestão: frente, traseira, as duas laterais, interior e painel. O sistema padroniza o formato sem cortar o carro.</p>
        <div className="grid grid-cols-1 gap-3 min-[430px]:grid-cols-2">
          {fotos.map((f) => (
            <div key={f.id} className="space-y-1">
              <img src={fotoUrl(f.path)} alt="" className="aspect-[4/3] w-full rounded-2xl object-cover" />
              <div className="flex flex-wrap items-center gap-2">
                {f.capa ? <span className="selo">Capa</span> : <form action={acaoFoto.bind(null, a.id, f.id, "capa")}><button className="chip">Capa</button></form>}
                <form action={acaoFoto.bind(null, a.id, f.id, "subir")}><button className="chip min-w-11 justify-center" aria-label="Mover para antes">↑</button></form>
                <form action={acaoFoto.bind(null, a.id, f.id, "apagar")}><button className="chip min-w-11 justify-center" aria-label="Apagar foto">✕</button></form>
              </div>
            </div>
          ))}
        </div>
        <EnviarFotos anuncio={a.id} />
      </section>
      {a.status !== "removido" && (
        <form action={salvarDescricao.bind(null, a.id)} className="card space-y-3" aria-label="Descrição">
          <CampoDescricao inicial={a.descricao} />
          <Botao>Salvar descrição</Botao>
        </form>
      )}
      {a.status !== "removido" && <FichaTecnica a={a} />}
      <details className="space-y-3"><summary className="min-h-11 cursor-pointer font-medium">Editar dados</summary><FormAnuncio key={a.descricao} a={a} acao={salvarAnuncio.bind(null, a.id)} /></details>
    </div>
  );
}
