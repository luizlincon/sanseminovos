"use client";
import Link from "next/link";
import { useState, useTransition } from "react";
import { moverEtapa } from "@/app/acoes/crm";
import { ETAPAS } from "@/lib/crm";
import { dataHora, dinheiro } from "@/lib/formato";

export type ClienteCard = { id: string; nome: string; interesse: string; etapa: string; etiquetas: string[]; vencida: boolean; orcamento?: number | null; ultimoContato?: string | null; proxima?: { titulo: string; vence_em: string } | null };

/** Arrastar no computador, tocar no seletor no celular. */
export default function Kanban({ clientes, filtrado }: { clientes: ClienteCard[]; filtrado?: boolean }) {
  const [erro, setErro] = useState("");
  const [movendo, iniciar] = useTransition();
  function mover(id: string, etapa: string) {
    if (clientes.find((c) => c.id === id)?.etapa === etapa) return;
    let motivo: string | undefined;
    if (etapa === "perdido") {
      motivo = window.prompt("Por que perdeu essa venda?")?.trim();
      if (!motivo) return;
    }
    iniciar(async () => setErro((await moverEtapa(id, etapa, motivo)).erro ?? ""));
  }
  return (
    <>
      {erro && <p role="alert" className="mb-2 text-sm text-marca-escura">{erro}</p>}
      <div className={`flex snap-x gap-3 overflow-x-auto pb-3 ${movendo ? "opacity-60" : ""}`}>
        {/* com filtro, esconde colunas vazias: no celular o resultado ficaria fora da tela */}
        {ETAPAS.filter(([codigo]) => !filtrado || clientes.some((c) => c.etapa === codigo)).map(([codigo, nome]) => {
          const lista = clientes.filter((c) => c.etapa === codigo);
          return (
            <section key={codigo} onDragOver={(e) => e.preventDefault()} onDrop={(e) => mover(e.dataTransfer.getData("id"), codigo)} className="w-[84%] shrink-0 snap-start rounded-[22px] border border-linha bg-fundo p-3 sm:w-72">
              <h2 className="mb-2 text-base">{nome} <span className="text-suave">{lista.length}</span></h2>
              <div className="space-y-2">
                {lista.map((c) => (
                  <article key={c.id} draggable onDragStart={(e) => e.dataTransfer.setData("id", c.id)} className={`card rounded-2xl p-3 ${c.vencida ? "border-marca" : ""}`}>
                    <Link href={`/painel/crm/${c.id}`} className="block min-h-11">
                      <p className="font-medium">{c.nome}</p>
                      {c.interesse && <p className="text-sm text-suave">{c.interesse}</p>}
                      {c.orcamento != null && Number(c.orcamento) > 0 && <p className="text-sm font-bold tabular-nums">Orçamento {dinheiro(c.orcamento)}</p>}
                      {c.ultimoContato && <p className="text-xs text-suave">Último contato {dataHora(c.ultimoContato)}</p>}
                      {c.proxima && <p className="text-xs font-semibold">Próxima ação: {c.proxima.titulo} · {dataHora(c.proxima.vence_em)}</p>}
                      {c.vencida && <p className="text-xs font-semibold text-marca-escura">Tarefa atrasada</p>}
                      {c.etiquetas.map((e) => <span key={e} className="selo mr-1">{e}</span>)}
                    </Link>
                    <select aria-label={`Mover ${c.nome}`} value={c.etapa} onChange={(e) => mover(c.id, e.target.value)} className="campo min-h-11">
                      {ETAPAS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}
                    </select>
                  </article>
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </>
  );
}
