"use client";
import { useEffect } from "react";

/** Registra a visita, os cliques marcados com data-evento e o tempo com a página visível. */
export default function Rastro({ anuncio, loja }: { anuncio?: string; loja?: string }) {
  useEffect(() => {
    const enviar = (t: string, seg?: number) => {
      const corpo = JSON.stringify({ t, a: anuncio, s: loja, seg });
      if (!navigator.sendBeacon?.("/api/evento", corpo)) void fetch("/api/evento", { method: "POST", body: corpo, keepalive: true }).catch(() => {});
    };
    // pequena espera: não conta quem só passou pela página
    const visita = setTimeout(() => enviar(anuncio ? "visita" : "loja"), 800);
    let total = 0, desde = document.visibilityState === "visible" ? Date.now() : 0;
    const fechar = () => {
      if (desde) total += Date.now() - desde;
      desde = 0;
      if (anuncio && total >= 1000) enviar("tempo", Math.round(total / 1000));
    };
    const visibilidade = () => (document.visibilityState === "visible" ? (desde ||= Date.now()) : fechar());
    const clique = (e: MouseEvent) => {
      const t = (e.target as Element).closest?.("[data-evento]")?.getAttribute("data-evento");
      if (t) enviar(t);
    };
    document.addEventListener("visibilitychange", visibilidade);
    window.addEventListener("pagehide", fechar);
    document.addEventListener("click", clique, true);
    return () => {
      clearTimeout(visita);
      fechar();
      document.removeEventListener("visibilitychange", visibilidade);
      window.removeEventListener("pagehide", fechar);
      document.removeEventListener("click", clique, true);
    };
  }, [anuncio, loja]);
  return null;
}
