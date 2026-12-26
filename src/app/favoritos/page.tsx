import Link from "next/link";
import CardAnuncio, { CAMPOS_CARD, type Card } from "@/components/CardAnuncio";
import { exigirLogin, marcarTaBonito } from "@/lib/sessao";

export default async function Favoritos() {
  const { sb } = await exigirLogin();
  const { data } = await sb.from("favoritos").select(`anuncios(${CAMPOS_CARD}, status)`).order("criado_em", { ascending: false });
  const brutos = (data ?? []).map((f) => f.anuncios as unknown as (Card & { status: string }) | null).filter((a): a is Card & { status: string } => a?.status === "ativo");
  const { itens } = await marcarTaBonito(brutos);
  return (
    <>
      <h1 className="mb-1">Favoritos</h1>
      <p className="mb-4 text-suave">Se um favorito baixar de preço, avisamos em <Link href="/alertas" className="font-semibold underline">Alertas</Link>.</p>
      {itens.length ? <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 2xl:grid-cols-4">{itens.map((a) => <CardAnuncio key={a.id} a={a} logado />)}</div>
        : <p className="card">Você ainda não salvou nenhum veículo. <Link href="/" className="underline">Ver anúncios</Link></p>}
    </>
  );
}
