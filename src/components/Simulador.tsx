"use client";
import { useState } from "react";
import { simularCompra, simularRefinanciamento } from "@/lib/financiamento";
import { dinheiro } from "@/lib/formato";
import { numeroBR } from "@/lib/numero";
import Mascara from "@/components/Mascara";
import { mascarar } from "@/lib/mascara";

export default function Simulador({ valorInicial, taxa, bancos }: { valorInicial?: number; taxa?: number; bancos: { banco: string; mes: number }[] }) {
  const [modo, setModo] = useState<"comprar" | "refinanciar">("comprar");
  const [valor, setValor] = useState(valorInicial ? mascarar("dinheiro", String(valorInicial)) : "");
  const [entrada, setEntrada] = useState("");
  const [saldo, setSaldo] = useState("");
  const [percentual, setPercentual] = useState("70");
  const [juros, setJuros] = useState(taxa ? String(taxa).replace(".", ",") : "");
  const v = numeroBR(valor) ?? 0;
  const j = Number(juros.replace(",", "."));
  const taxaOk = juros !== "" && j >= 0 && j <= 20;
  const compra = simularCompra(v, numeroBR(entrada) ?? 0, taxaOk ? j : 0);
  const refin = simularRefinanciamento(v, numeroBR(percentual) ?? 0, numeroBR(saldo) ?? 0, taxaOk ? j : 0);
  const prazos = modo === "comprar" ? compra.prazos : refin.prazos;
  const pronto = v > 0 && taxaOk && prazos[0].parcela > 0;
  const campo = (rotulo: string, valorAtual: string, mudar: (s: string) => void, dinheiroBR = true) => (
    <label className="rotulo">{rotulo}{dinheiroBR
      ? <Mascara tipo="dinheiro" value={valorAtual} onChange={(e) => mudar(e.target.value)} />
      : <input value={valorAtual} onChange={(e) => mudar(e.target.value)} inputMode="decimal" maxLength={6} className="campo" />}</label>
  );
  return (
    <section className="card space-y-4" aria-label="Simulador">
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Tipo de simulação">
        {([["comprar", "Financiar compra"], ["refinanciar", "Refinanciar meu carro"]] as const).map(([m, t]) => (
          <button key={m} type="button" aria-pressed={modo === m} onClick={() => setModo(m)} className={`${modo === m ? "btn-1" : "btn-2"} px-3 text-center leading-tight`}>{t}</button>
        ))}
      </div>
      {modo === "refinanciar" && <p className="text-sm">Quer levantar dinheiro usando o seu carro? Veja quanto pode conseguir e como ficariam as parcelas.</p>}
      <div className="grid gap-3 sm:grid-cols-2">
        {campo(modo === "comprar" ? "Preço do veículo (R$)" : "Quanto vale o seu carro (R$)", valor, setValor)}
        {modo === "comprar" ? campo("Entrada (R$) — vazio é sem entrada", entrada, setEntrada) : (
          <>
            {campo("Quanto ainda deve nele (R$)", saldo, setSaldo)}
            {campo("Parte do valor que o banco empresta (%)", percentual, setPercentual, false)}
          </>
        )}
        {campo("Juros ao mês (%)", juros, setJuros, false)}
      </div>
      {bancos.length > 0 && (
        <label className="rotulo">Usar a taxa de um banco
          <select className="campo" value="" onChange={(e) => e.target.value && setJuros(e.target.value.replace(".", ","))}>
            <option value="">Escolher</option>
            {bancos.map((b) => <option key={b.banco} value={b.mes}>{String(b.mes).replace(".", ",")}% · {b.banco}</option>)}
          </select>
        </label>
      )}
      {!taxaOk && juros !== "" && <p role="alert" className="text-sm text-marca-escura">Informe uma taxa entre 0 e 20% ao mês.</p>}
      <div aria-live="polite" className="space-y-3">
        {modo === "comprar" && v > 0 && <p>Valor financiado: <strong>{dinheiro(compra.financiado)}</strong></p>}
        {modo === "refinanciar" && v > 0 && (
          <div className="rounded-2xl bg-fundo p-4">
            <p className="text-sm text-suave">Você pode conseguir em dinheiro, aproximadamente</p>
            <p className="break-words text-3xl font-semibold">{dinheiro(refin.liberado)}</p>
            {refin.liberado === 0 && <p className="text-sm">O que você ainda deve é maior que o valor que costuma ser liberado.</p>}
          </div>
        )}
        {pronto && (
          <ul className="space-y-2">
            {prazos.map((p) => (
              <li key={p.meses} className="flex flex-wrap items-center justify-between gap-x-3 rounded-2xl border border-linha px-4 py-3">
                <span><strong>{p.meses}x</strong> de <strong>{dinheiro(Math.round(p.parcela))}</strong></span>
                <span className="text-sm text-suave">total {dinheiro(Math.round(modo === "comprar" ? p.totalComEntrada : p.total))}{modo === "comprar" ? " com a entrada" : ""}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      {modo === "refinanciar" && <p className="text-sm text-suave">A taxa sugerida é a de compra de veículo. Refinanciamento costuma sair mais caro: troque pela taxa da sua proposta. O percentual emprestado varia de banco para banco.</p>}
      <p className="text-sm text-suave">Simulação, não é proposta nem aprovação de crédito. Não inclui IOF, tarifas e seguros, que aumentam a parcela. Peça o CET (custo total) antes de assinar. Nunca pague adiantado para liberar empréstimo.</p>
    </section>
  );
}
