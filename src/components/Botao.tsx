"use client";
import { useFormStatus } from "react-dom";

export default function Botao({ children, className = "btn-1", ...p }: React.ButtonHTMLAttributes<HTMLButtonElement>) {
  const { pending } = useFormStatus();
  return <button {...p} className={className} disabled={pending || p.disabled}>{pending ? "Aguarde…" : children}</button>;
}
