"use client";
import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

type EventoInstalar = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
const DISPENSA = "san-instalar-dispensado-em";
const VISITAS = "san-visitas";

/** Registra o service worker e oferece instalar o app (Android: prompt nativo; iOS: instrução). */
export default function InstalarApp() {
  const [evento, setEvento] = useState<EventoInstalar | null>(null);
  const [ios, setIos] = useState(false);
  const [mostrarIos, setMostrarIos] = useState(false);
  const rota = usePathname() ?? "";

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {});
    }
    const instalado = window.matchMedia("(display-mode: standalone)").matches
      || (navigator as { standalone?: boolean }).standalone === true;
    if (instalado) return;
    // não insiste: só a partir da segunda visita e respeita a dispensa por 14 dias
    const visitas = Number(localStorage.getItem(VISITAS) ?? 0) + 1;
    localStorage.setItem(VISITAS, String(visitas));
    const dispensado = Number(localStorage.getItem(DISPENSA) ?? 0);
    if (visitas < 2 || Date.now() - dispensado < 14 * 86_400_000) return;
    const ehIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
    const quadro = ehIos ? requestAnimationFrame(() => setIos(true)) : 0;
    const ouvir = (e: Event) => { e.preventDefault(); setEvento(e as EventoInstalar); };
    window.addEventListener("beforeinstallprompt", ouvir);
    return () => { cancelAnimationFrame(quadro); window.removeEventListener("beforeinstallprompt", ouvir); };
  }, []);

  if ((!evento && !ios) || rota.startsWith("/anuncio/") || rota.startsWith("/painel")) return null;
  const dispensar = () => {
    localStorage.setItem(DISPENSA, String(Date.now()));
    setEvento(null); setIos(false);
  };
  return (
    <div className="fixed inset-x-3 bottom-[calc(4.5rem+env(safe-area-inset-bottom))] z-40 rounded-[22px] bg-tinta p-4 text-white shadow-2xl md:right-6 md:bottom-6 md:left-auto md:w-96">
      <p className="font-extrabold">Instalar o app do San Seminovos</p>
      <p className="mt-1 text-sm text-white/85">
        Fica na tela do celular e avisa quando a sua busca achar carro ou um favorito baixar de preço.
      </p>
      {mostrarIos && (
        <p className="mt-2 rounded-2xl bg-white/10 p-3 text-sm">
          No iPhone: toque em <strong>Compartilhar</strong> e depois em <strong>Adicionar à Tela de Início</strong>.
          Depois abra pelo ícone para ativar os avisos.
        </p>
      )}
      <div className="mt-3 flex gap-2">
        {evento ? (
          <button className="btn-1 flex-1" onClick={async () => {
            await evento.prompt();
            const escolha = await evento.userChoice.catch(() => ({ outcome: "dismissed" }));
            if (escolha.outcome === "accepted") setEvento(null); else dispensar();
          }}>Instalar o app</button>
        ) : (
          <button className="btn-1 flex-1" onClick={() => setMostrarIos(true)}>Como instalar</button>
        )}
        <button className="btn border border-white/30 text-white" onClick={dispensar}>Agora não</button>
      </div>
    </div>
  );
}
