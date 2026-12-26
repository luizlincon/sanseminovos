"use client";
import { mascarar, valorInicial, type TipoMascara } from "@/lib/mascara";

/** Campo com máscara. Mantém o cursor no lugar ao editar no meio do número. */
export default function Mascara({ tipo, defaultValue, onChange, className = "campo", ...resto }: { tipo: TipoMascara } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...resto}
      className={className}
      type={tipo === "telefone" ? "tel" : "text"}
      inputMode={tipo === "telefone" ? "tel" : "numeric"}
      defaultValue={resto.value === undefined ? valorInicial(tipo, defaultValue) : undefined}
      onKeyDown={(e) => { if (e.key === "," && (tipo === "dinheiro" || tipo === "milhar")) e.preventDefault(); resto.onKeyDown?.(e); }}
      onChange={(e) => {
        const el = e.currentTarget;
        const antes = el.value.slice(0, el.selectionStart ?? el.value.length).replace(/\D/g, "").length;
        const noFim = el.selectionStart === el.value.length;
        el.value = mascarar(tipo, el.value);
        if (!noFim) {
          let i = 0, vistos = 0;
          while (i < el.value.length && vistos < antes) if (/\d/.test(el.value[i++])) vistos++;
          el.setSelectionRange(i, i);
        }
        onChange?.(e);
      }}
    />
  );
}
