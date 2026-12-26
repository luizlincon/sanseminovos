import Link from "next/link";
import BotaoComparar from "./BotaoComparar";
import BotaoTaBonito from "./BotaoTaBonito";
import { lerFicha } from "@/lib/ficha";
import { dinheiro, miniUrl, km } from "@/lib/formato";

export type Card = {
  id: string; tipo: string; marca: string; modelo: string; versao: string; ano: number; km: number; preco: number; cidade: string;
  cambio?: string; combustivel?: string; descricao?: string; ta_bonito?: number | null; ta_bonito_meu?: boolean; relevancia?: { nota: number; motivos: string[] }; ficha?: unknown; fipe_valor?: number | null; fipe_mes?: string | null;
  vendedores: { nome_publico: string; tipo: string; status: string; whatsapp?: string; slug?: string };
  fotos_anuncio: { path: string; capa: boolean; ordem: number }[];
};
export const CAMPOS_CARD = "id, tipo, marca, modelo, versao, ano, km, preco, cidade, cambio, combustivel, descricao, ficha, fipe_valor, fipe_mes, ta_bonito, vendedores!inner(nome_publico, tipo, status, whatsapp, slug), fotos_anuncio(path, capa, ordem)";
export const capa = (f: Card["fotos_anuncio"]) => [...f].sort((a, b) => Number(b.capa) - Number(a.capa) || a.ordem - b.ordem)[0];
export const selo = (v: { tipo: string; status: string }) =>
  v.status !== "aprovado" ? "Não verificado" : v.tipo === "loja" ? "Loja verificada" : "Autônomo verificado";
export { abaixoFipe } from "@/lib/preco";
import { abaixoFipe } from "@/lib/preco";

export default function CardAnuncio({ a, distancia, logado = false }: { a: Card; distancia?: number; logado?: boolean }) {
  const f = capa(a.fotos_anuncio);
  const pct = abaixoFipe(a);
  const extras = (lerFicha(a.ficha).extras ?? []).slice(0, 2);
  const verificado = a.vendedores.status === "aprovado";
  return (
    <article className="card entra relative flex flex-col overflow-hidden p-0 transition hover:-translate-y-0.5 hover:shadow-lg">
      <Link href={`/anuncio/${a.id}`} className="block flex-1">
        <div className="relative aspect-[4/3] bg-linha">
          {f
            ? <img src={miniUrl(f.path)} alt={`${a.marca} ${a.modelo}`} loading="lazy" className="h-full w-full object-cover" />
            : <span className="grid h-full place-items-center px-3 text-center text-sm text-suave">Sem foto ainda</span>}
          <span className={`${verificado ? "selo-verificado" : "selo"} absolute top-2 left-2 max-w-[55%] truncate shadow`}>
            <span className="max-[359px]:hidden sm:hidden">{verificado ? "Verificada" : "Não verificado"}</span>
            {/* tela muito estreita: só o sinal, para não ficar sob o botão Comparar */}
            <span className="min-[360px]:hidden" title={selo(a.vendedores)}>{verificado ? "✓" : "!"}</span>
            <span className="hidden sm:inline">{selo(a.vendedores)}</span>
          </span>
          {pct && <span className="adesivo absolute bottom-2 left-2">Abaixo da FIPE −{pct}%</span>}
        </div>
        <div className="space-y-1 p-3 sm:p-4">
          <p className="preco text-lg sm:text-[22px]">{dinheiro(a.preco)}</p>
          <h3 className="line-clamp-2 leading-snug font-bold">{a.marca} {a.modelo} <span className="font-medium text-suave">{a.versao}</span></h3>
          <p className="text-[13px] text-suave sm:text-sm">{a.ano} · {km(a.km)} · {a.cidade}{distancia != null && <> · {distancia < 1 ? "menos de 1" : Math.round(distancia)} km de você</>}</p>
          {!!extras.length && (
            <p className="flex flex-wrap gap-1 pt-0.5">{extras.map((e) => <span key={e} className="selo">{e}</span>)}</p>
          )}
          <p className="truncate pt-0.5 text-[13px] font-medium sm:text-sm">{a.vendedores.nome_publico}</p>
          {!!a.relevancia?.motivos.length && <p className="line-clamp-2 text-[12px] text-suave">{a.relevancia.motivos.slice(0, 2).join(" · ")}</p>}
        </div>
      </Link>
      <div className="px-3 pb-3 sm:px-4 sm:pb-4">
        <BotaoTaBonito id={a.id} total={a.ta_bonito ?? 0} ativo={!!a.ta_bonito_meu} logado={logado} nome={`${a.marca} ${a.modelo} ${a.ano}`} />
      </div>
      <BotaoComparar id={a.id} tipo={a.tipo} nome={`${a.marca} ${a.modelo} ${a.ano}`} variante="sobreFoto" />
    </article>
  );
}
