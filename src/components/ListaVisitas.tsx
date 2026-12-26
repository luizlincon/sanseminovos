import Link from "next/link";
import { desfechoVisita, remarcarVisita, responderVisita } from "@/app/acoes/visitas";
import Botao from "./Botao";
import QuandoVisita from "./QuandoVisita";
import { dataHora } from "@/lib/formato";
import { STATUS } from "@/lib/visitas";

export type Visita = {
  id: string; veiculo: string; loja: string; endereco: string; comprador_nome: string; quando: string; status: string;
  cancelada_por: string | null; motivo: string; conversa_id: string | null; cliente_id: string | null; anuncio_id: string | null;
};

export default function ListaVisitas({ itens, daLoja, agora }: { itens: Visita[]; daLoja: boolean; agora: number }) {
  const viva = (v: Visita) => (v.status === "pendente" || v.status === "confirmada") && new Date(v.quando).getTime() > agora;
  const proximas = itens.filter(viva).sort((a, b) => a.quando.localeCompare(b.quando));
  const antigas = itens.filter((v) => !viva(v)).sort((a, b) => b.quando.localeCompare(a.quando)).slice(0, 20);
  const semResposta = (acao: "cancelar" | "recusar", v: Visita, rotulo: string) => (
    <details>
      <summary className="btn-2 w-full list-none">{rotulo}</summary>
      <form action={responderVisita.bind(null, v.id, acao, daLoja)} className="space-y-2 pt-2">
        <label className="rotulo">Motivo (opcional)<input name="motivo" maxLength={200} className="campo" /></label>
        <Botao className="btn-1 w-full">{acao === "recusar" ? "Confirmar recusa" : "Confirmar cancelamento"}</Botao>
      </form>
    </details>
  );
  const cartao = (v: Visita) => {
    const situacao = !viva(v) && (v.status === "confirmada" || v.status === "pendente") ? "realizada" : v.status;
    return (
      <article key={v.id} aria-label={`Visita ${v.veiculo}`} className="card space-y-3 p-4">
        <div>
          <p className="flex flex-wrap items-center justify-between gap-2">
            <strong className="text-lg">{dataHora(v.quando)}</strong>
            <span className={`selo ${v.status === "confirmada" ? "bg-emerald-50 text-emerald-800" : ""}`}>{daLoja && v.status === "pendente" && viva(v) ? "Aguardando você" : STATUS[situacao]}</span>
          </p>
          <p className="font-medium">{v.veiculo}</p>
          <p className="text-sm text-suave">{daLoja ? v.comprador_nome : <>{v.loja}{v.endereco && ` · ${v.endereco}`}</>}</p>
          {v.cancelada_por && <p className="text-sm text-suave">Encerrada {v.cancelada_por === "loja" ? "pela loja" : "pelo comprador"}{v.motivo && `: ${v.motivo}`}</p>}
        </div>
        <div className="flex flex-wrap gap-2 text-sm">
          {v.conversa_id && <Link href={`/mensagens/${v.conversa_id}`} className="btn-2">Abrir chat</Link>}
          {daLoja && v.cliente_id && <Link href={`/painel/crm/${v.cliente_id}`} className="btn-2">Ficha do cliente</Link>}
          {viva(v) && <a href={`/visitas/${v.id}/agenda`} className="btn-2">Pôr na agenda do celular</a>}
        </div>
        {viva(v) && daLoja && v.status === "pendente" && (
          <form action={responderVisita.bind(null, v.id, "confirmar", true)}><Botao className="btn-1 w-full">Confirmar visita</Botao></form>
        )}
        {viva(v) && !daLoja && (
          <details>
            <summary className="btn-2 w-full list-none">Remarcar</summary>
            <form action={remarcarVisita.bind(null, v.id)} className="space-y-2 pt-2"><QuandoVisita /><Botao className="btn-1 w-full">Pedir novo horário</Botao></form>
          </details>
        )}
        {viva(v) && (daLoja && v.status === "pendente" ? semResposta("recusar", v, "Recusar") : semResposta("cancelar", v, "Cancelar visita"))}
        {daLoja && v.status === "confirmada" && !viva(v) && (
          <div className="flex flex-wrap gap-2">
            <form action={desfechoVisita.bind(null, v.id, "compareceu")}><Botao className="btn-1">Compareceu</Botao></form>
            <form action={desfechoVisita.bind(null, v.id, "faltou")}><Botao className="btn-2">Faltou</Botao></form>
          </div>
        )}
      </article>
    );
  };
  return (
    <div className="space-y-3">
      {!proximas.length && <p className="card">Nenhuma visita marcada.{!daLoja && <> <Link href="/?vendedor=loja" className="underline">Ver carros de lojas oficiais</Link></>}</p>}
      {proximas.map(cartao)}
      {antigas.length > 0 && (
        <details>
          <summary className="min-h-11 cursor-pointer content-center font-medium">Histórico ({antigas.length})</summary>
          <div className="space-y-3 pt-2">{antigas.map(cartao)}</div>
        </details>
      )}
    </div>
  );
}
