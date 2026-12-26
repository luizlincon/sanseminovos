import type { Metadata } from "next";
import Link from "next/link";
import { LembrarComparacao } from "@/components/BotaoComparar";
import Compartilhar from "@/components/Compartilhar";
import { comparar, type Comparavel } from "@/lib/comparar";
import { lerFicha } from "@/lib/ficha";
import { dinheiro, km, miniUrl } from "@/lib/formato";
import { numeroBR } from "@/lib/numero";
import { semAcento } from "@/lib/busca";
import { parecidos } from "@/lib/similares";
import { publico } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Comparar veículos", description: "Ficha técnica, preço e referência FIPE lado a lado." };

type F = { ids?: string; tipo?: string; de?: string; ate?: string; ano?: string; kmax?: string; q?: string };
type Linha = Comparavel & { id: string; tipo: string; marca: string; modelo: string; versao: string; descricao: string; fotos_anuncio: { path: string; ordem: number }[] };
const CAMPOS = "id, tipo, marca, modelo, versao, descricao, preco, ano, km, cambio, combustivel, cidade, fipe_valor, fipe_mes, ficha, fotos_anuncio(path, ordem)";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX = 3;

export default async function Comparar({ searchParams }: { searchParams: Promise<F> }) {
  const f = await searchParams;
  const ids = [...new Set((f.ids ?? "").split(",").filter((i) => UUID.test(i)))].slice(0, MAX);
  const sb = publico();
  const { data } = ids.length ? await sb.from("anuncios").select(CAMPOS).in("id", ids).eq("status", "ativo") : { data: [] };
  const achados = (data ?? []) as unknown as Linha[];
  const escolhidos = ids.map((i) => achados.find((a) => a.id === i)).filter((a): a is Linha => !!a).map((a) => ({ ...a, ficha: lerFicha(a.ficha) }));
  const tipo = escolhidos[0]?.tipo ?? (f.tipo === "moto" ? "moto" : "carro");
  const lista = escolhidos.filter((a) => a.tipo === tipo);
  const url = (novos: string[]) => {
    const p = new URLSearchParams(Object.entries(f).filter(([k, v]) => k !== "ids" && v) as [string, string][]);
    if (novos.length) p.set("ids", novos.join(","));
    return `/comparar?${p}`;
  };
  const atuais = lista.map((a) => a.id);

  let q = sb.from("anuncios").select(CAMPOS).eq("status", "ativo").eq("tipo", tipo).order("preco").limit(1000);
  const de = numeroBR(f.de ?? ""), ate = numeroBR(f.ate ?? ""), ano = numeroBR(f.ano ?? ""), kmax = numeroBR(f.kmax ?? "");
  if (de) q = q.gte("preco", de);
  if (ate) q = q.lte("preco", ate);
  if (ano) q = q.gte("ano", ano);
  if (kmax) q = q.lte("km", kmax);
  const termo = (f.q ?? "").replace(/[^\p{L}\p{N} -]/gu, "").trim().slice(0, 60);
  if (termo) for (const p of termo.split(/\s+/)) q = q.ilike("busca", `%${semAcento(p)}%`);
  const filtrando = !!(de || ate || ano || kmax || termo);
  const disponiveis = lista.length < MAX ? (((await q).data ?? []) as unknown as Linha[]).filter((a) => !atuais.includes(a.id)) : [];
  // sem filtro, mostra os parecidos; com filtro, o que a pessoa pediu
  const sugeridos = !filtrando && lista.length ? parecidos(lista, disponiveis) : [];
  const opcoes: { item: Linha; motivo?: string }[] = sugeridos.length ? sugeridos : disponiveis.slice(0, 24).map((item) => ({ item }));

  const nome = (a: Linha) => `${a.marca} ${a.modelo} ${a.ano}`;
  const linhas = lista.length > 1 ? comparar(lista) : [];
  const colunas = { gridTemplateColumns: `repeat(${lista.length || 1}, minmax(0, 1fr))` };

  return (
    <div className="space-y-5">
      <h1>Comparar {tipo === "moto" ? "motos" : "carros"}</h1>
      <LembrarComparacao tipo={tipo} ids={atuais} />
      {lista.length > 0 && (
        <div className="grid gap-2" style={colunas}>
          {lista.map((a) => {
            const foto = [...a.fotos_anuncio].sort((x, y) => x.ordem - y.ordem)[0];
            return (
              <div key={a.id} className="card space-y-2 p-2 text-center sm:p-4">
                {foto && <img src={miniUrl(foto.path)} alt={nome(a)} className="aspect-[4/3] w-full rounded-2xl object-cover" />}
                <p className="break-words text-sm font-semibold">{nome(a)}</p>
                <p className="font-semibold">{dinheiro(a.preco)}</p>
                <Link href={`/anuncio/${a.id}`} className="btn-1 w-full px-2 text-sm">Ver anúncio</Link>
                <Link href={url(atuais.filter((i) => i !== a.id))} className="btn-2 w-full px-2 text-sm">Remover</Link>
              </div>
            );
          })}
        </div>
      )}
      {linhas.length > 0 && (
        <>
          <section className="grid gap-2" style={colunas} aria-label="Resumo">
            {lista.map((a, i) => (
              <div key={a.id} className="card p-3 text-sm">
                <p className="font-semibold">Vantagens do {a.modelo} {a.ano}</p>
                <ul className="list-inside list-disc">{linhas.filter((l) => l.melhores[i]).map((l) => <li key={l.nome}>{l.nome}</li>)}</ul>
                {!linhas.some((l) => l.melhores[i]) && <p className="text-suave">Sem diferença a favor nos dados informados.</p>}
              </div>
            ))}
          </section>
          <section className="card space-y-3 p-3 sm:p-5" aria-label="Ficha lado a lado">
            {linhas.map((l) => (
              <div key={l.nome}>
                <h3 className="text-center text-xs font-semibold uppercase text-suave">{l.nome}</h3>
                <div className="mt-1 grid gap-2" style={colunas}>
                  {l.valores.map((v, i) => (
                    <p key={i} className={`break-words rounded-2xl p-2 text-center text-sm ${l.melhores[i] ? "border-2 border-emerald-600 bg-emerald-50 font-semibold" : "bg-fundo"}`}>
                      {l.melhores[i] && <span aria-label="vantagem">✓ </span>}{v}
                    </p>
                  ))}
                </div>
              </div>
            ))}
          </section>
          {lista.some((a) => a.descricao) && (
            <section className="card space-y-2 p-3 sm:p-5" aria-label="Descrições">
              <h3 className="text-center text-xs font-semibold uppercase text-suave">Descrição do vendedor</h3>
              <div className="grid gap-2" style={colunas}>
                {lista.map((a) => <p key={a.id} className="line-clamp-[10] whitespace-pre-line rounded-2xl bg-fundo p-2 text-sm">{a.descricao || "não informado"}</p>)}
              </div>
            </section>
          )}
          <p className="text-sm text-suave">Comparação apenas de dados: não há veículo “melhor” para todo mundo. Ficha técnica e itens são informados pelo vendedor, confira no veículo. A referência FIPE vem de um serviço público não oficial.</p>
          <Compartilhar titulo="Comparação de veículos" />
        </>
      )}
      {lista.length < MAX && (
        <section className="space-y-3">
          <h2>{lista.length ? "Adicionar outro" : "Escolha o primeiro"}</h2>
          {lista.length > 0 && !filtrando && <p className="text-sm text-suave">{sugeridos.length ? "Parecidos com a sua escolha: mesmo tipo, preço até 30% de diferença e até 5 anos, ordenados por preço, ano, km, câmbio e combustível. A marca não pesa." : "Não há anúncios parecidos agora; veja outras opções."}</p>}
          {!opcoes.length && <p className="card p-4">Nenhum veículo com esses filtros. <Link className="underline" href={atuais.length ? `/comparar?ids=${atuais.join(",")}` : "/comparar"}>Limpar</Link></p>}
          <ul className="grid gap-2 sm:grid-cols-2" aria-label={sugeridos.length ? "Parecidos" : "Opções"}>
            {opcoes.map(({ item: a, motivo }) => {
              const foto = [...a.fotos_anuncio].sort((x, y) => x.ordem - y.ordem)[0];
              return (
                <li key={a.id} className="card flex flex-wrap items-center gap-3 p-3">
                  {foto && <img src={miniUrl(foto.path)} alt="" loading="lazy" className="aspect-[4/3] w-20 rounded-xl object-cover" />}
                  <span className="min-w-32 flex-1 text-sm">
                    <strong className="line-clamp-2">{nome(a)}</strong>{dinheiro(a.preco)} · {km(a.km)}
                    {motivo && <span className="block text-xs text-suave">{motivo}</span>}
                  </span>
                  <Link href={url([...atuais, a.id])} className="btn-2 ml-auto px-4" aria-label={`Comparar ${nome(a)}`}>Comparar</Link>
                </li>
              );
            })}
          </ul>
          <details open={filtrando || !lista.length}>
            <summary className="text-sm font-medium">Filtrar por preço, ano, km ou nome</summary>
          <form className="card grid grid-cols-2 gap-2 p-4" action="/comparar">
            {atuais.length > 0 && <input type="hidden" name="ids" value={atuais.join(",")} />}
            {!atuais.length && <label className="rotulo col-span-2">Tipo<select name="tipo" defaultValue={tipo} className="campo"><option value="carro">Carros</option><option value="moto">Motos</option></select></label>}
            {atuais.length > 0 && <input type="hidden" name="tipo" value={tipo} />}
            <label className="rotulo col-span-2">Marca ou modelo<input name="q" defaultValue={f.q} className="campo" /></label>
            <label className="rotulo">Preço de<input name="de" inputMode="numeric" defaultValue={f.de} className="campo" /></label>
            <label className="rotulo">Até<input name="ate" inputMode="numeric" defaultValue={f.ate} className="campo" /></label>
            <label className="rotulo">Ano mínimo<input name="ano" inputMode="numeric" defaultValue={f.ano} className="campo" /></label>
            <label className="rotulo">Km máxima<input name="kmax" inputMode="numeric" defaultValue={f.kmax} className="campo" /></label>
            <button className="btn-2 col-span-2">Filtrar opções</button>
          </form>
          </details>
        </section>
      )}
    </div>
  );
}
