import Link from "next/link";
import CardAnuncio, { CAMPOS_CARD, type Card } from "@/components/CardAnuncio";
import PertoDeMim from "@/components/PertoDeMim";
import ParaVoce from "@/components/ParaVoce";
import { buscar, ORDENS, RAIOS, type Filtros } from "@/lib/busca";
import { NOMES_CIDADES } from "@/lib/cidades";
import { CIDADE_PADRAO, MARCA } from "@/lib/marca";
import type { Metadata } from "next";
import Mascara from "@/components/Mascara";

export async function generateMetadata({ searchParams }: { searchParams: Promise<Filtros> }): Promise<Metadata> {
  const f = await searchParams;
  const alvo = [f.marca || (f.tipo === "moto" ? "Motos" : "Carros e motos"), "seminovos em", f.cidade || CIDADE_PADRAO].join(" ");
  return { title: alvo.slice(0, 80), description: `${alvo} no ${MARCA}.` };
}

export default async function Busca({ searchParams }: { searchParams: Promise<Filtros> }) {
  const f = await searchParams;
  const { itens, total, pagina, paginas, marcas, raio } = await buscar(f, CAMPOS_CARD);
  const ate30 = Number((f.ate ?? "").replace(/\D/g, "")) === 30000;
  const url = (mudancas: Partial<Filtros>) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...f, pagina: undefined, ...mudancas })) if (v) q.set(k, String(v));
    return q.size ? `/?${q}` : "/";
  };
  const chip = (rotulo: string, ativo: boolean, href: string) => (
    <Link key={rotulo} href={href} className={`chip ${ativo ? "chip-on" : ""}`}>{rotulo}</Link>
  );
  const limpo = !Object.entries(f).some(([k, v]) => v && k !== "pagina");
  const sel = (nome: keyof Filtros, rotulo: string, opcoes: [string, string][]) => (
    <label className="rotulo">{rotulo}
      <select name={nome} defaultValue={f[nome] ?? (nome === "raio" ? String(raio) : "")} className="campo">
        {opcoes.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
      </select>
    </label>
  );
  const num = (nome: keyof Filtros, rotulo: string) => (
    <label className="rotulo">{rotulo}<Mascara tipo={nome === "de" || nome === "ate" ? "dinheiro" : nome === "km" ? "milhar" : "ano"} name={nome} defaultValue={f[nome]} /></label>
  );
  return (
    <>
      <h1>Seu próximo seminovo em {CIDADE_PADRAO}</h1>
      <form action="/" className="sticky top-14 z-10 -mx-4 space-y-3 bg-fundo/85 px-4 py-3 backdrop-blur-xl">
        <div className="flex gap-2">
          <input name="q" defaultValue={f.q} placeholder="Modelo, marca, loja ou cidade" aria-label="Buscar" className="campo mt-0 rounded-full" />
          <button className="btn-1 shrink-0 whitespace-nowrap">Buscar</button>
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1">
          {chip("Todos", limpo, "/")}
          {chip("Carros", f.tipo === "carro", url({ tipo: f.tipo === "carro" ? "" : "carro" }))}
          {chip("Motos", f.tipo === "moto", url({ tipo: f.tipo === "moto" ? "" : "moto" }))}
          {chip("Até R$ 30 mil", ate30, url({ ate: ate30 ? "" : "30000" }))}
          {chip("Lojas oficiais", f.vendedor === "loja", url({ vendedor: f.vendedor === "loja" ? "" : "loja" }))}
          <PertoDeMim ativo={!!f.perto} params={new URLSearchParams(Object.entries(f).filter(([, v]) => v) as [string, string][]).toString()} />
          {chip("Favoritos", false, "/favoritos")}
        </div>
      </form>
      <details className="card mb-4 py-3">
        <summary className="min-h-11 cursor-pointer font-medium">Filtros e ordenação</summary>
        <form action="/" key={url({})} className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
          {f.q && <input type="hidden" name="q" value={f.q} />}
          {f.perto && <input type="hidden" name="perto" value={f.perto} />}
          {raio && sel("raio", "Raio", RAIOS.map((r): [string, string] => [String(r), `até ${r} km`]))}
          {sel("tipo", "Tipo", [["", "Todos"], ["carro", "Carro"], ["moto", "Moto"]])}
          {sel("marca", "Marca", [["", "Todas"], ...marcas.map((m): [string, string] => [m, m])])}
          {sel("cidade", "Cidade", [["", "Todas"], ...NOMES_CIDADES.map((c): [string, string] => [c, c])])}
          {sel("vendedor", "Vendedor", [["", "Todos"], ["loja", "Loja oficial"], ["autonomo", "Autônomo"]])}
          {num("de", "Preço mínimo")}{num("ate", "Preço máximo")}
          {num("anode", "Ano mínimo")}{num("anoate", "Ano máximo")}
          {num("km", "Km máximo")}
          {sel("ordem", "Ordenar", Object.entries(ORDENS))}
          <div className="col-span-2 flex gap-2 self-end"><button className="btn-1">Aplicar</button><Link href="/" className="btn-2">Limpar filtros</Link></div>
        </form>
      </details>
      {!Object.values(f).some(Boolean) && <ParaVoce />}
      {raio && (
        <div className="mb-3 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Raio de busca">
          {RAIOS.map((r) => chip(`${r} km`, r === raio, url({ raio: String(r) })))}
        </div>
      )}
      <p className="mb-3 text-sm text-suave" aria-live="polite">
        {total} {total === 1 ? "resultado" : "resultados"}
        {!limpo && <> · <Link href="/" className="underline">limpar filtros</Link></>}
      </p>
      {itens.length ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{(itens as unknown as (Card & { distancia?: number })[]).map((a) => <CardAnuncio key={a.id} a={a} distancia={a.distancia} />)}</div>
      ) : (
        <div className="card py-12 text-center">
          <h2>Nada por aqui ainda</h2>
          <p className="mt-2 text-suave">Tente outro modelo, aumente a faixa de preço ou veja tudo.</p>
          <Link href="/" className="btn-1 mt-4">Ver todos os anúncios</Link>
        </div>
      )}
      {paginas > 1 && (
        <nav className="mt-8 flex items-center justify-center gap-3" aria-label="Páginas">
          {pagina > 1 && <Link className="btn-2" href={url({ pagina: String(pagina - 1) })}>Anterior</Link>}
          <span className="text-sm text-suave">{pagina} de {paginas}</span>
          {pagina < paginas && <Link className="btn-2" href={url({ pagina: String(pagina + 1) })}>Próxima</Link>}
        </nav>
      )}
    </>
  );
}
