import Link from "next/link";
import BotaoComparar from "./BotaoComparar";
import { dinheiro, miniUrl, km } from "@/lib/formato";

export type Card = {
  id: string; tipo: string; marca: string; modelo: string; versao: string; ano: number; km: number; preco: number; cidade: string;
  vendedores: { nome_publico: string; tipo: string; status: string };
  fotos_anuncio: { path: string; capa: boolean; ordem: number }[];
};
export const CAMPOS_CARD = "id, tipo, marca, modelo, versao, ano, km, preco, cidade, vendedores!inner(nome_publico, tipo, status), fotos_anuncio(path, capa, ordem)";
export const capa = (f: Card["fotos_anuncio"]) => [...f].sort((a, b) => Number(b.capa) - Number(a.capa) || a.ordem - b.ordem)[0];
export const selo = (v: { tipo: string; status: string }) =>
  v.status !== "aprovado" ? "Não verificado" : v.tipo === "loja" ? "✓ Loja oficial" : "✓ Autônomo verificado";

export default function CardAnuncio({ a, distancia }: { a: Card; distancia?: number }) {
  const f = capa(a.fotos_anuncio);
  return (
    <article className="card entra flex flex-col overflow-hidden p-0 transition hover:-translate-y-0.5 hover:shadow-lg">
      <Link href={`/anuncio/${a.id}`} className="block flex-1">
        <div className="aspect-[4/3] bg-linha">
          {f && <img src={miniUrl(f.path)} alt={`${a.marca} ${a.modelo}`} loading="lazy" className="h-full w-full object-cover" />}
        </div>
        <div className="space-y-1 p-4 pb-2">
          <p className="text-xl font-semibold text-marca">{dinheiro(a.preco)}</p>
          <h3 className="line-clamp-2 font-medium">{a.marca} {a.modelo} <span className="text-suave">{a.versao}</span></h3>
          <p className="text-sm text-suave">{a.ano} · {km(a.km)} · {a.cidade}{distancia != null && <> · {distancia < 1 ? "menos de 1" : Math.round(distancia)} km de você</>}</p>
          <p className="flex items-center justify-between gap-2 pt-1 text-sm">
            <span className="min-w-0 truncate">{a.vendedores.nome_publico}</span>
            <span className="selo shrink-0">{selo(a.vendedores)}</span>
          </p>
        </div>
      </Link>
      <div className="px-4 pb-4"><BotaoComparar id={a.id} tipo={a.tipo} nome={`${a.marca} ${a.modelo} ${a.ano}`} /></div>
    </article>
  );
}
