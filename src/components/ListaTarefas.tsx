import Link from "next/link";
import { tarefa } from "@/app/acoes/crm";
import { dataHora, fone, waLink } from "@/lib/formato";
import Botao from "./Botao";

export type Tarefa = { id: string; titulo: string; vence_em: string; cliente_id: string; clientes_crm?: { nome: string; telefone: string } | null };

export default function ListaTarefas({ itens, volta, agora }: { itens: Tarefa[]; volta: string; agora: number }) {
  return (
    <ul className="space-y-2">
      {itens.map((t) => {
        const atrasada = new Date(t.vence_em).getTime() < agora;
        return (
          <li key={t.id} className={`rounded-2xl border p-3 ${atrasada ? "border-marca bg-red-50" : "border-linha"}`}>
            <p className="font-medium">{t.titulo}</p>
            <p className="text-sm text-suave">{atrasada && <strong className="text-marca-escura">Atrasada · </strong>}{dataHora(t.vence_em)}
</p>
            {t.clientes_crm && (
              <div className="text-sm">
                <Link className="flex min-h-11 items-center underline" href={`/painel/crm/${t.cliente_id}`}>{t.clientes_crm.nome}</Link>
                <a className="flex min-h-11 items-center underline" href={waLink(t.clientes_crm.telefone, "")} target="_blank" rel="noopener noreferrer">{fone(t.clientes_crm.telefone)}</a>
              </div>
            )}
            <div className="mt-2 flex gap-2">
              <form action={tarefa.bind(null, t.id, "concluir", volta)}><Botao className="btn-2">Concluir</Botao></form>
              <form action={tarefa.bind(null, t.id, "adiar", volta)}><Botao className="btn-2">Adiar 1 dia</Botao></form>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
