import Link from "next/link";
import { cookies } from "next/headers";
import { esquecerPreferencias, salvarPreferencias } from "@/app/acoes/preferencias";
import Botao from "@/components/Botao";
import { COOKIE, lerPref } from "@/lib/preferencias";
import { publico } from "@/lib/supabase/server";

export const metadata = { title: "O que você procura?", robots: { index: false } };

export default async function Procuro({ searchParams }: { searchParams: Promise<{ tipo?: string }> }) {
  const atual = lerPref((await cookies()).get(COOKIE)?.value);
  const tipo = (await searchParams).tipo === "moto" ? "moto" : (await searchParams).tipo === "carro" ? "carro" : (atual?.tipo ?? "carro");
  const { data } = await publico().from("anuncios").select("marca").eq("status", "ativo").eq("tipo", tipo).limit(2000);
  const marcas = [...new Set((data ?? []).map((a) => a.marca))].sort();
  return (
    <div className="mx-auto max-w-lg space-y-4">
      <h1>O que você procura?</h1>
      <p className="text-suave">Com isso mostramos primeiro os veículos que combinam com você. Fica salvo só neste aparelho.</p>
      <div className="flex gap-2">
        {(["carro", "moto"] as const).map((t) => <Link key={t} href={`/procuro?tipo=${t}`} aria-current={tipo === t ? "true" : undefined} className={tipo === t ? "btn-1 flex-1" : "btn-2 flex-1"}>{t === "carro" ? "Carro" : "Moto"}</Link>)}
      </div>
      <form action={salvarPreferencias} key={tipo} className="card space-y-3">
        <input type="hidden" name="tipo" value={tipo} />
        <div className="grid grid-cols-2 gap-2">
          <label className="rotulo">Preço de (R$)<input name="preco_min" inputMode="numeric" defaultValue={atual?.preco_min} className="campo" /></label>
          <label className="rotulo">Até (R$)<input name="preco_max" inputMode="numeric" defaultValue={atual?.preco_max} className="campo" /></label>
          <label className="rotulo">Ano a partir de<input name="ano_min" inputMode="numeric" maxLength={4} defaultValue={atual?.ano_min} className="campo" /></label>
          <label className="rotulo">Câmbio<select name="cambio" defaultValue={atual?.cambio ?? ""} className="campo"><option value="">Tanto faz</option><option value="manual">Manual</option><option value="automatico">Automático</option></select></label>
        </div>
        {marcas.length > 0 && (
          <fieldset>
            <legend className="rotulo">Marcas de preferência (opcional)</legend>
            <div className="grid grid-cols-2 gap-x-3">
              {marcas.map((m) => <label key={m} className="flex min-h-11 items-center gap-2"><input type="checkbox" name="marcas" value={m} defaultChecked={atual?.marcas?.includes(m)} className="size-5 shrink-0" />{m}</label>)}
            </div>
          </fieldset>
        )}
        <Botao className="btn-1 w-full">Ver veículos para mim</Botao>
      </form>
      {atual && <form action={esquecerPreferencias}><Botao className="btn-2 w-full">Esquecer minhas preferências</Botao></form>}
    </div>
  );
}
