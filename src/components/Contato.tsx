"use client";
import { useState } from "react";
import { registrarLead } from "@/app/acoes/publico";
import Mascara from "@/components/Mascara";

export default function Contato({ anuncio, link, consentimento }: { anuncio: string; link: string; consentimento: string }) {
  const [nome, setNome] = useState("");
  const [telefone, setTelefone] = useState("");
  const [aceito, setAceito] = useState(false);
  const [pedido, setPedido] = useState("");
  const completo = aceito && nome.trim().length > 1 && telefone.replace(/\D/g, "").length >= 10;
  const dados = { anuncio, nome, telefone, aceito };
  return (
    <div className="space-y-3">
      <a href={link} data-evento="whatsapp" target="_blank" rel="noopener noreferrer" onClick={() => void registrarLead({ ...dados, tipo: "whatsapp" })} className="btn-zap w-full text-lg">
        Chamar no WhatsApp
      </a>
      <details>
        <summary className="min-h-11 cursor-pointer text-sm font-medium">Quero que o vendedor me retorne</summary>
        <div className="space-y-3 pt-2">
          <label className="rotulo">Seu nome<input value={nome} onChange={(e) => setNome(e.target.value)} className="campo" autoComplete="name" /></label>
          <label className="rotulo">Seu WhatsApp<Mascara tipo="telefone" value={telefone} onChange={(e) => setTelefone(e.target.value)} autoComplete="tel" /></label>
          <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" checked={aceito} onChange={(e) => setAceito(e.target.checked)} className="size-5" />{consentimento}</label>
          <div className="flex flex-wrap gap-2">
            {(["testdrive", "simulacao"] as const).map((t) => (
              <button key={t} type="button" className="btn-2" disabled={!completo || (!!pedido && pedido !== "erro")}
                onClick={async () => { const r = await registrarLead({ ...dados, tipo: t }); setPedido(r?.ok ? t : "erro"); }}>
                {t === "testdrive" ? "Pedir test drive" : "Simular financiamento"}
              </button>
            ))}
          </div>
          {pedido === "erro"
            ? <p role="alert" className="text-sm font-medium text-marca">Não deu para enviar agora. Tente de novo ou chame no WhatsApp.</p>
            : pedido && <p role="status" className="text-sm text-emerald-700">Pedido enviado ao vendedor.</p>}
          <p className="text-xs text-suave">Simulação é só um pedido de contato: não há aprovação nem promessa de crédito.</p>
        </div>
      </details>
    </div>
  );
}
