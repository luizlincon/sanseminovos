import Link from "next/link";
import { alternarAlertaBusca, apagarBusca, lerAlertas } from "@/app/acoes/alertas";
import AtivarPush from "@/components/AtivarPush";
import Botao from "@/components/Botao";
import { dataHora } from "@/lib/formato";
import { exigirLogin } from "@/lib/sessao";

export const metadata = { title: "Alertas e buscas salvas", robots: { index: false } };

export default async function Alertas() {
  const { sb, user } = await exigirLogin();
  const [{ data: alertas }, { data: buscas }] = await Promise.all([
    sb.from("alertas").select("id, tipo, anuncio_id, texto, lida_em, criado_em")
      .eq("user_id", user.id).order("criado_em", { ascending: false }).limit(50),
    sb.from("buscas_salvas").select("id, nome, filtros, alerta, criado_em")
      .eq("user_id", user.id).order("criado_em", { ascending: false }),
  ]);
  const naoLidos = (alertas ?? []).filter((a) => !a.lida_em).length;
  const linkBusca = (filtros: Record<string, string>) => {
    const q = new URLSearchParams(Object.entries(filtros ?? {}).filter(([, v]) => v));
    return q.size ? `/?${q}` : "/";
  };
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <div>
        <h1>Alertas</h1>
        <p className="text-suave">Aviso de busca salva e de favorito que baixou de preço. Só o que você pediu; desligue quando quiser.</p>
      </div>

      <AtivarPush contexto="Aviso quando a sua busca salva achar veículo ou um favorito baixar de preço. Nada de propaganda." />
      <section className="card space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2>Novidades{naoLidos > 0 && ` (${naoLidos})`}</h2>
          {naoLidos > 0 && <form action={lerAlertas}><Botao className="btn-2">Marcar como lidos</Botao></form>}
        </div>
        {!alertas?.length && <p className="text-suave">Nenhum alerta ainda. Salve uma busca na vitrine ou favorite um veículo: se baixar de preço, avisamos aqui.</p>}
        {alertas?.map((a) => (
          <div key={a.id} className={`rounded-2xl p-3 ${a.lida_em ? "bg-fundo" : "border border-marca bg-papel"}`}>
            {a.anuncio_id
              ? <Link href={`/anuncio/${a.anuncio_id}`} className="block min-h-11 font-medium">{a.texto}</Link>
              : <p className="font-medium">{a.texto}</p>}
            <p className="text-xs text-suave">{dataHora(a.criado_em)}{!a.lida_em && " · novo"}</p>
          </div>
        ))}
      </section>

      <section className="card space-y-3">
        <h2>Minhas buscas salvas</h2>
        {!buscas?.length && (
          <p className="text-suave">Nenhuma busca salva. Na <Link href="/" className="font-semibold underline">vitrine</Link>, filtre do seu jeito e toque em “Salvar esta busca com alerta”.</p>
        )}
        {buscas?.map((b) => (
          <div key={b.id} className="rounded-2xl bg-fundo p-3">
            <Link href={linkBusca(b.filtros as Record<string, string>)} className="block min-h-11 font-bold">{b.nome}</Link>
            <p className="text-sm text-suave">Alerta {b.alerta ? "ligado" : "desligado"} · salva em {dataHora(b.criado_em)}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              <form action={alternarAlertaBusca.bind(null, b.id, !b.alerta)}>
                <Botao className="chip">{b.alerta ? "Desligar alerta" : "Ligar alerta"}</Botao>
              </form>
              <form action={apagarBusca.bind(null, b.id)}><Botao className="chip">Apagar busca</Botao></form>
            </div>
          </div>
        ))}
      </section>
    </div>
  );
}
