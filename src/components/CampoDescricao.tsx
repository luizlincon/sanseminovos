"use client";
import { useState } from "react";

const DICA = "Ex.: único dono, revisões em dia, pneus novos, IPVA pago, detalhes de lataria ou pintura, motivo da venda, aceita troca.";

export default function CampoDescricao({ inicial = "", rotulo = "Descrição do veículo" }: { inicial?: string; rotulo?: string }) {
  const [texto, setTexto] = useState(inicial);
  return (
    <label className="rotulo">{rotulo}
      <textarea name="descricao" value={texto} onChange={(e) => setTexto(e.target.value)} rows={7} maxLength={3000} placeholder={DICA} className="campo" />
      <span className="mt-1 block text-right text-xs font-normal">{texto.length}/3000</span>
    </label>
  );
}
