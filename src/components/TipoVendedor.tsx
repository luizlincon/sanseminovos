"use client";
import { useState } from "react";
import Mascara from "@/components/Mascara";

export default function TipoVendedor() {
  const [tipo, setTipo] = useState("loja");
  const loja = tipo === "loja";
  return (
    <>
      <fieldset className="flex gap-2"><legend className="rotulo mb-1">Você é</legend>
        {[["loja", "Loja"], ["autonomo", "Autônomo"]].map(([v, t]) => (
          <label key={v} className={`chip cursor-pointer ${tipo === v ? "chip-on" : ""}`}><input type="radio" name="tipo" value={v} checked={tipo === v} onChange={() => setTipo(v)} className="sr-only" />{t}</label>
        ))}
      </fieldset>
      <label className="rotulo">{loja ? "CNPJ" : "CPF (nunca é publicado)"}<Mascara key={loja ? "cnpj" : "cpf"} tipo="documento" name="documento" required /></label>
      {loja && (
        <>
          <label className="rotulo">Endereço<input name="endereco" required maxLength={200} className="campo" /></label>
          <label className="rotulo">Responsável<input name="responsavel" required maxLength={120} className="campo" /></label>
          <label className="rotulo">Horário de atendimento<input name="horario" maxLength={120} placeholder="Seg a sáb, 9h às 18h" className="campo" /></label>
          <label className="rotulo">Foto da fachada<input name="fachada" type="file" accept="image/*" className="campo py-3" /></label>
        </>
      )}
    </>
  );
}
