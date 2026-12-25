"use client";
import { useState, useTransition } from "react";
import { aplicarFipe, opcoesFipe } from "@/app/acoes/ficha";

type Opcao = { codigo: string; nome: string };

export default function BuscarFipe({ anuncio }: { anuncio: string }) {
  const [listas, setListas] = useState<Opcao[][]>([]);
  const [escolha, setEscolha] = useState<string[]>([]);
  const [erro, setErro] = useState("");
  const [indo, iniciar] = useTransition();

  const carregar = (anteriores: string[]) =>
    iniciar(async () => {
      const r = await opcoesFipe(anuncio, anteriores[0], anteriores[1]);
      setErro(r.erro ?? (r.opcoes?.length ? "" : "Essa versão não tem o ano do anúncio na FIPE. Escolha outra."));
      if (r.opcoes) setListas((l) => [...l.slice(0, anteriores.length), r.opcoes!]);
    });

  function escolher(nivel: number, v: string) {
    const novas = [...escolha.slice(0, nivel), v];
    setEscolha(novas);
    setListas((l) => l.slice(0, nivel + 1));
    setErro("");
    if (!v) return;
    if (nivel < 2) return carregar(novas);
    iniciar(async () => {
      const r = await aplicarFipe(anuncio, novas[0], novas[1], v);
      setErro(r.erro ?? "");
      if (!r.erro) setListas([]);
    });
  }

  if (!listas.length) return (
    <>
      <button type="button" className="btn-2 w-full" disabled={indo} onClick={() => { setEscolha([]); carregar([]); }}>{indo ? "Consultando…" : "Buscar na tabela FIPE"}</button>
      {erro && <p role="alert" className="text-sm text-marca-escura">{erro}</p>}
    </>
  );
  return (
    <div className="space-y-2">
      {listas.map((l, i) => (
        <label key={i} className="rotulo">{["Marca na FIPE", "Modelo e versão", "Ano e combustível"][i]}
          <select className="campo" value={escolha[i] ?? ""} onChange={(e) => escolher(i, e.target.value)} disabled={indo}>
            <option value="">Escolha</option>
            {l.map((o) => <option key={o.codigo} value={o.codigo}>{o.nome}</option>)}
          </select>
        </label>
      ))}
      {indo && <p role="status" className="text-sm text-suave">Consultando…</p>}
      {erro && <p role="alert" className="text-sm text-marca-escura">{erro}</p>}
    </div>
  );
}
