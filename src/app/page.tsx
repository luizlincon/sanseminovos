import Link from "next/link";
import CardAnuncio, { CAMPOS_CARD, abaixoFipe, capa, selo, type Card } from "@/components/CardAnuncio";
import BotaoComparar from "@/components/BotaoComparar";
import BotaoTaBonito from "@/components/BotaoTaBonito";
import Icone from "@/components/Icone";
import PertoDeMim from "@/components/PertoDeMim";
import ParaVoce from "@/components/ParaVoce";
import { buscar, ORDENS, RAIOS, type Filtros } from "@/lib/busca";
import { NOMES_CIDADES } from "@/lib/cidades";
import { lerFicha } from "@/lib/ficha";
import { dinheiro, fotoUrl, km, waLink } from "@/lib/formato";
import { CIDADE_PADRAO, MARCA } from "@/lib/marca";
import type { Metadata } from "next";
import Mascara from "@/components/Mascara";
import { salvarBusca } from "@/app/acoes/alertas";
import { marcarTaBonito } from "@/lib/sessao";
import Botao from "@/components/Botao";

export async function generateMetadata({ searchParams }: { searchParams: Promise<Filtros> }): Promise<Metadata> {
  const f = await searchParams;
  const alvo = [f.marca || (f.tipo === "moto" ? "Motos" : "Carros e motos"), "seminovos em", f.cidade || CIDADE_PADRAO].join(" ");
  return { title: alvo.slice(0, 80), description: `${alvo} no ${MARCA}.` };
}

export default async function Busca({ searchParams }: { searchParams: Promise<Filtros> }) {
  const f = await searchParams;
  const { itens, total, pagina, paginas, marcas, raio, janelaCortada } = await buscar(f, CAMPOS_CARD);
  const ate50 = Number((f.ate ?? "").replace(/\D/g, "")) === 50000;
  const url = (mudancas: Partial<Filtros>) => {
    const q = new URLSearchParams();
    for (const [k, v] of Object.entries({ ...f, pagina: undefined, ...mudancas })) if (v) q.set(k, String(v));
    return q.size ? `/?${q}` : "/";
  };
  const chip = (rotulo: string, ativo: boolean, href: string) => (
    <Link key={rotulo} href={href} className={`chip ${ativo ? "chip-on" : ""}`}>{rotulo}</Link>
  );
  const limpo = !Object.entries(f).some(([k, v]) => v && k !== "pagina");
  const ativos = Object.entries(f).filter(([k, v]) => v && !["pagina", "q", "ordem", "perto", "raio"].includes(k)).length;
  const salvaveis = Object.entries(f).filter(([k, v]) => v && !["pagina", "ordem", "perto", "raio"].includes(k));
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
  const formularioFiltros = (colunas: string) => (
    <form action="/" key={url({})} className={`grid gap-3 ${colunas}`}>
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
      <div className="flex flex-wrap gap-2 self-end"><button className="btn-1">Aplicar</button><Link href="/" className="btn-2">Limpar</Link></div>
    </form>
  );
  const marcados = await marcarTaBonito(itens as unknown as (Card & { distancia?: number })[]);
  const lista = marcados.itens;
  // oferta da capa: o primeiro anúncio real da vitrine limpa, sem inventar destaque
  const destaque = limpo && pagina === 1 && lista.length > 2 ? lista[0] : null;
  const grade = destaque ? lista.slice(1) : lista;
  const fotoDestaque = destaque ? capa(destaque.fotos_anuncio) : null;
  const pctDestaque = destaque ? abaixoFipe(destaque) : null;
  const extrasDestaque = destaque ? (lerFicha(destaque.ficha).extras ?? []).slice(0, 3) : [];
  const fraseDestaque = destaque?.descricao?.split("\n").map((l) => l.trim()).find(Boolean)?.slice(0, 140);
  return (
    <>
      {/* no celular o topo é só busca e categorias, colado no cabeçalho preto */}
      <section className="hidden rounded-[26px] bg-tinta px-8 pt-9 pb-12 text-white md:block">
        <p className="text-xs font-bold tracking-[0.18em] text-white/70 uppercase">Brasília e entorno · ofertas de hoje</p>
        <h1 className="mt-2 max-w-2xl text-5xl leading-[1.05]">
          Carro e moto de <span className="text-[#ff4d6a]">loja verificada</span> no DF.
        </h1>
        <p className="mt-3 max-w-xl text-base text-white/85">
          Preço comparado com a FIPE, km exato no anúncio e conversa direto no WhatsApp da loja. Sem sinal antes de ver o veículo.
        </p>
      </section>
      <form action="/" className="topo-busca -mx-3 -mt-3 space-y-2 rounded-b-3xl bg-tinta px-3 pt-1 pb-3 sm:-mx-4 sm:-mt-6 md:sticky md:top-14 md:z-10 md:-mt-7 md:mx-0 md:space-y-3 md:rounded-none md:bg-fundo/90 md:pt-1 md:pb-2 md:backdrop-blur">
        <div className="flex gap-1.5 rounded-full border border-linha bg-papel p-1.5 shadow-[0_8px_24px_rgba(60,45,20,.18)]">
          <input name="q" defaultValue={f.q} placeholder="Carro ou moto" aria-label="Buscar" className="min-h-11 min-w-0 flex-1 rounded-full bg-transparent px-4 text-base outline-none" />
          <button className="btn-1 shrink-0 whitespace-nowrap">Buscar</button>
        </div>
        <div className="flex gap-2 overflow-x-auto pb-1">
          {chip("Todos", limpo, "/")}
          {chip("Carros", f.tipo === "carro", url({ tipo: f.tipo === "carro" ? "" : "carro" }))}
          {chip("Motos", f.tipo === "moto", url({ tipo: f.tipo === "moto" ? "" : "moto" }))}
          {chip("Até R$ 50 mil", ate50, url({ ate: ate50 ? "" : "50000" }))}
          {chip("Loja oficial", f.vendedor === "loja", url({ vendedor: f.vendedor === "loja" ? "" : "loja" }))}
          <PertoDeMim ativo={!!f.perto} params={new URLSearchParams(Object.entries(f).filter(([, v]) => v) as [string, string][]).toString()} />
          {chip("Favoritos", false, "/favoritos")}
        </div>
      </form>

      <nav aria-label="Atalhos" className="mt-3 grid grid-cols-4 gap-2 md:hidden">
        {([["/favoritos", "Favoritos", "favorito"], ["/comparar", "Comparar", "comparar"], ["/financiamento", "Financiar", "financiar"], ["/visitas", "Visitas", "visitas"]] as const).map(([h, t, i]) => (
          <Link key={h} href={h} className="flex min-h-16 flex-col items-center justify-center gap-1 rounded-2xl border border-linha bg-papel text-xs font-semibold">
            <Icone nome={i} className="h-6 w-6 text-marca" />{t}
          </Link>
        ))}
      </nav>

      <div id="explorar" className="mt-3 grid scroll-mt-16 items-start gap-5 md:mt-4 lg:grid-cols-[260px_minmax(0,1fr)]">
        <aside className="card sticky top-36 hidden lg:block" aria-label="Filtros">
          <h2 className="mb-3 text-lg">Filtrar ofertas</h2>
          {formularioFiltros("grid-cols-1")}
        </aside>
        <div className="min-w-0">
          <details className="card mb-3 px-4 py-0 lg:hidden">
            <summary className="flex min-h-11 cursor-pointer items-center justify-between font-bold">
              Filtros e ordenação
              {ativos > 0 && <span className="selo bg-tinta text-white">{ativos} ativo{ativos > 1 ? "s" : ""}</span>}
            </summary>
            <div className="pt-3">{formularioFiltros("grid-cols-2")}</div>
          </details>
          {limpo && <ParaVoce />}
          {raio && (
            <div className="mb-3 flex gap-2 overflow-x-auto pb-1" role="group" aria-label="Raio de busca">
              {RAIOS.map((r) => chip(`${r} km`, r === raio, url({ raio: String(r) })))}
            </div>
          )}
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <p className="text-sm text-suave" aria-live="polite">
              {total} {total === 1 ? "oferta" : "ofertas"}{janelaCortada && " · ordenando as 480 mais recentes por relevância"}
              {!limpo && <> · <Link href="/" className="font-semibold underline">limpar filtros</Link></>}
            </p>
            {salvaveis.length > 0 && (
              <form action={salvarBusca} className="ml-auto">
                <input type="hidden" name="filtros" value={JSON.stringify(Object.fromEntries(Object.entries(f).filter(([k, v]) => v && k !== "pagina" && k !== "perto" && k !== "raio" && k !== "ordem")))} />
                <Botao className="chip">Salvar esta busca com alerta</Botao>
              </form>
            )}
          </div>

          {destaque && (
            <article className="card entra mb-5 hidden overflow-hidden p-0 sm:block">
              <div className="grid sm:grid-cols-2">
                <Link href={`/anuncio/${destaque.id}`} className="relative block aspect-[4/3] bg-linha sm:aspect-auto sm:min-h-72">
                  {fotoDestaque
                    ? <img src={fotoUrl(fotoDestaque.path)} alt={`${destaque.marca} ${destaque.modelo}`} className="absolute inset-0 h-full w-full object-cover" />
                    : <span className="grid h-full place-items-center text-suave">Sem foto ainda</span>}
                  <span className="selo-verificado absolute top-3 left-3 shadow">{selo(destaque.vendedores)}</span>
                  {pctDestaque && <span className="adesivo absolute bottom-3 left-3 text-sm">Abaixo da FIPE −{pctDestaque}%</span>}
                </Link>
                <div className="space-y-2 p-5 sm:p-6">
                  <p className="text-xs font-bold tracking-[0.18em] text-suave uppercase">Oferta da capa</p>
                  <h2 className="text-2xl leading-tight sm:text-3xl">
                    <Link href={`/anuncio/${destaque.id}`}>{destaque.marca} {destaque.modelo} <span className="font-semibold text-suave">{destaque.versao}</span></Link>
                  </h2>
                  <p className="preco text-3xl sm:text-4xl">{dinheiro(destaque.preco)}</p>
                  <p className="text-suave">{destaque.ano} · {km(destaque.km)}{destaque.cambio ? ` · ${destaque.cambio === "automatico" ? "automático" : "manual"}` : ""} · {destaque.cidade}</p>
                  {fraseDestaque && <p className="leading-snug">“{fraseDestaque}”</p>}
                  {!!extrasDestaque.length && <p className="flex flex-wrap gap-1.5">{extrasDestaque.map((e) => <span key={e} className="selo">{e}</span>)}</p>}
                  <p className="text-sm font-semibold">{destaque.vendedores.nome_publico}</p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    {destaque.vendedores.whatsapp && (
                      <a className="btn-zap" target="_blank" rel="noopener noreferrer"
                        href={waLink(destaque.vendedores.whatsapp, `Olá! Vi o ${destaque.marca} ${destaque.modelo} ${destaque.ano} no San Seminovos. Ainda está disponível?`)}>
                        Chamar no WhatsApp
                      </a>
                    )}
                    <Link className="btn-2" href={`/anuncio/${destaque.id}`}>Ver anúncio</Link>
                    <BotaoTaBonito id={destaque.id} total={destaque.ta_bonito ?? 0} ativo={!!destaque.ta_bonito_meu} logado={marcados.logado} nome={`${destaque.marca} ${destaque.modelo} ${destaque.ano}`} />
                    <BotaoComparar id={destaque.id} tipo={destaque.tipo} nome={`${destaque.marca} ${destaque.modelo} ${destaque.ano}`} className="btn-2" />
                  </div>
                </div>
              </div>
            </article>
          )}

          {grade.length ? (
            <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 2xl:grid-cols-4">
              {/* no celular a oferta da capa entra na grade, no mesmo formato das outras */}
              {destaque && <div className="sm:hidden"><CardAnuncio a={destaque} logado={marcados.logado} /></div>}
              {grade.map((a) => <CardAnuncio key={a.id} a={a} distancia={a.distancia} logado={marcados.logado} />)}
            </div>
          ) : !destaque && (limpo ? (
            <div className="card py-12 text-center">
              <h2>Ainda não há anúncios</h2>
              <p className="mt-2 text-suave">Tem um carro ou moto para vender? Seja o primeiro a anunciar.</p>
              <Link href="/painel/anuncios/novo" className="btn-1 mt-4">Anunciar meu veículo</Link>
            </div>
          ) : (
            <div className="card py-12 text-center">
              <h2>Nada por aqui ainda</h2>
              <p className="mt-2 text-suave">Tente outro modelo, aumente a faixa de preço ou veja tudo o que está no pátio.</p>
              <Link href="/" className="btn-1 mt-4">Ver todos os anúncios</Link>
            </div>
          ))}
          {paginas > 1 && (
            <nav className="mt-8 flex items-center justify-center gap-3" aria-label="Páginas">
              {pagina > 1 && <Link className="btn-2" href={url({ pagina: String(pagina - 1) })}>Anterior</Link>}
              <span className="text-sm text-suave">{pagina} de {paginas}</span>
              {pagina < paginas && <Link className="btn-2" href={url({ pagina: String(pagina + 1) })}>Próxima</Link>}
            </nav>
          )}
        </div>
      </div>
    </>
  );
}
