"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

const chave = (tipo: string) => `comparar-${tipo}`;
const ler = (tipo: string): string[] => {
  try {
    const l = JSON.parse(localStorage.getItem(chave(tipo)) ?? "[]");
    return Array.isArray(l) ? l.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
};
const gravar = (tipo: string, ids: string[]) => {
  try {
    localStorage.setItem(chave(tipo), JSON.stringify(ids));
  } catch {}
};

/** Junta com o que a pessoa já estava comparando (até 3 do mesmo tipo) e abre o comparador. */
export default function BotaoComparar({ id, tipo, nome, className = "btn-2 w-full", variante }: { id: string; tipo: string; nome: string; className?: string; variante?: "sobreFoto" }) {
  const router = useRouter();
  function ir() {
    const ids = [...ler(tipo).filter((x) => x !== id), id].slice(-3);
    gravar(tipo, ids);
    router.push(`/comparar?ids=${ids.join(",")}`);
  }
  if (variante === "sobreFoto") {
    return (
      <button type="button" onClick={ir} aria-label={`Comparar ${nome}`} data-sobre-foto
        className="absolute top-2 right-2 min-h-11 rounded-full bg-tinta/85 px-3 text-xs font-bold text-white shadow backdrop-blur transition hover:bg-tinta">
        Comparar
      </button>
    );
  }
  return <button type="button" onClick={ir} className={className} aria-label={`Comparar ${nome}`}>Comparar</button>;
}

/** O comparador guarda o que está na tela, para o próximo "Comparar" somar. */
export function LembrarComparacao({ tipo, ids }: { tipo: string; ids: string[] }) {
  const lista = ids.join(",");
  useEffect(() => gravar(tipo, lista ? lista.split(",") : []), [tipo, lista]);
  return null;
}
