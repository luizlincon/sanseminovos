import Link from "next/link";
import { cookies } from "next/headers";
import CardAnuncio, { CAMPOS_CARD, type Card } from "./CardAnuncio";
import { COOKIE, lerPref, paraVoce } from "@/lib/preferencias";
import { publico } from "@/lib/supabase/server";

export default async function ParaVoce() {
  const p = lerPref((await cookies()).get(COOKIE)?.value);
  if (!p)
    return (
      <section className="card mb-3 space-y-2 p-3">
        <h2 className="text-sm">Que veículo você está procurando?</h2>
        <div className="flex gap-2">
          <Link href="/procuro?tipo=carro" className="btn-2 flex-1">Carro</Link>
          <Link href="/procuro?tipo=moto" className="btn-2 flex-1">Moto</Link>
        </div>
      </section>
    );
  let q = publico().from("anuncios").select(`${CAMPOS_CARD}, cambio`).eq("status", "ativo").eq("tipo", p.tipo).order("publicado_em", { ascending: false }).limit(500);
  if (p.preco_max) q = q.lte("preco", p.preco_max * 1.1);
  const lista = paraVoce(p, ((await q).data ?? []) as unknown as (Card & { cambio: string })[]);
  return (
    <section className="mb-6 space-y-3" aria-label="Para você">
      <div className="flex items-center justify-between gap-2"><h2>Para você</h2><Link href="/procuro" className="flex min-h-11 items-center text-sm underline">Ajustar</Link></div>
      {!lista.length && <p className="card p-4">Ainda não há veículos nesse perfil. Ajuste a faixa de preço ou o ano.</p>}
      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-3 2xl:grid-cols-4">{lista.map((a) => <CardAnuncio key={a.id} a={a} />)}</div>
    </section>
  );
}
