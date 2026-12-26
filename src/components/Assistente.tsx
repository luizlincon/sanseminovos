import Link from "next/link";
import type { Carro, Sugestao } from "@/lib/cerebro";
import { dinheiro, waLink } from "@/lib/formato";

const COR = { quente: "bg-marca text-white", morno: "bg-amber-100 text-amber-900", frio: "bg-fundo" };
export const Temperatura = ({ t }: { t: Sugestao["temperatura"] }) => <span className={`selo ${COR[t]}`}>{t}</span>;

export function Assistente({ s, faltando, carros, telefone }: { s: Sugestao | null; faltando: string[]; carros: (Carro & { motivos?: string[] })[]; telefone: string }) {
  return (
    <section className="card space-y-3 border-tinta/20" aria-label="Assistente">
      <h2 className="flex items-center justify-between gap-2">Próximo passo {s && <Temperatura t={s.temperatura} />}</h2>
      {s ? <p><strong>{s.acao}.</strong> <span className="text-suave">{s.motivo}.</span></p> : <p className="text-suave">Nada pendente com este cliente.</p>}
      {s?.mensagem && (
        <>
          <p className="rounded-2xl bg-fundo p-3 text-sm">{s.mensagem}</p>
          <a className="btn-zap w-full" href={waLink(telefone, s.mensagem)} target="_blank" rel="noopener noreferrer">Revisar e enviar no WhatsApp</a>
        </>
      )}
      {faltando.length > 0 && <p className="text-sm text-suave">Completar no perfil: {faltando.join(", ")}.</p>}
      {carros.length > 0 && (
        <div className="space-y-1">
          <p className="text-sm font-medium">Do seu estoque que podem servir</p>
          {carros.map((a) => <Link key={a.id} href={`/painel/anuncios/${a.id}`} className="flex min-h-11 items-center justify-between gap-2 rounded-2xl bg-fundo px-3 text-sm"><span>{a.marca} {a.modelo} {a.ano}{!!a.motivos?.length && <span className="block text-xs text-suave">{a.motivos.join(" · ")}</span>}</span><strong>{dinheiro(a.preco)}</strong></Link>)}
        </div>
      )}
    </section>
  );
}
