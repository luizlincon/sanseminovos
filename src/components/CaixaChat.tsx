"use client";
import { useEffect, useRef, useState, useTransition } from "react";
import { responder } from "@/app/acoes/chat";

export default function CaixaChat({ conversa, total, rapidas = [] }: { conversa: string; total: number; rapidas?: string[] }) {
  const [texto, setTexto] = useState("");
  const [erro, setErro] = useState("");
  const [indo, iniciar] = useTransition();
  const fim = useRef<HTMLDivElement>(null);
  // com chaves: navegadores novos devolvem uma Promise na rolagem, e o React não pode recebê-la
  useEffect(() => {
    fim.current?.scrollIntoView({ block: "nearest" });
  }, [total]);
  function enviar(e: React.FormEvent) {
    e.preventDefault();
    const t = texto.trim();
    if (!t || indo) return;
    iniciar(async () => {
      const r = await responder(conversa, t);
      setErro(r.erro ?? "");
      if (!r.erro) setTexto("");
    });
  }
  return (
    <div ref={fim}>
      {erro && <p role="alert" className="mb-2 text-sm text-marca-escura">{erro}</p>}
      {!!rapidas.length && (
        <div className="mb-2 flex gap-2 overflow-x-auto pb-1" aria-label="Respostas rápidas">
          {rapidas.map((r) => (
            <button key={r} type="button" className="chip" onClick={() => setTexto((t) => (t.trim() ? `${t.trim()} ${r}` : r))}>{r}</button>
          ))}
        </div>
      )}
      <form onSubmit={enviar} className="sticky bottom-20 flex md:bottom-2 gap-2 rounded-full border border-linha bg-white p-1.5 shadow-lg">
        <input value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={1000} placeholder="Escreva uma mensagem" aria-label="Mensagem" className="min-h-11 min-w-0 flex-1 rounded-full px-3 text-base" />
        <button className="btn-1" disabled={indo || !texto.trim()}>Enviar</button>
      </form>
    </div>
  );
}
