"use client";
import { useEffect } from "react";

export default function Aviso({ texto, tipo }: { texto: string; tipo: string }) {
  // mostrado uma vez: apaga o cookie para não reaparecer na próxima tela
  useEffect(() => {
    document.cookie = "aviso=; max-age=0; path=/";
  }, [texto]);
  return (
    <p role="status" className={`entra mx-auto mt-3 max-w-6xl rounded-2xl px-4 py-3 text-sm ${tipo === "erro" ? "bg-red-50 text-marca-escura" : "bg-emerald-50 text-emerald-800"}`}>
      {texto}
    </p>
  );
}
