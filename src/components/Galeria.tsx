"use client";
import { useRef, useState } from "react";

export default function Galeria({ fotos, titulo }: { fotos: string[]; titulo: string }) {
  const [i, setI] = useState(0);
  const faixa = useRef<HTMLDivElement>(null);
  const ir = (n: number) => faixa.current?.scrollTo({ left: n * faixa.current.clientWidth, behavior: "smooth" });
  return (
    <div>
      <div className="relative overflow-hidden rounded-3xl bg-linha">
        <div ref={faixa} onScroll={(e) => setI(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))} className="flex snap-x snap-mandatory overflow-x-auto">
          {fotos.map((f, n) => <img key={f} data-evento="foto" src={f} alt={`${titulo} — foto ${n + 1}`} loading={n ? "lazy" : "eager"} className="aspect-[4/3] w-full shrink-0 snap-center object-cover" />)}
        </div>
        {fotos.length > 1 && <span className="absolute right-3 bottom-3 rounded-full bg-black/60 px-3 py-1 text-xs text-white">{i + 1}/{fotos.length}</span>}
      </div>
      {fotos.length > 1 && (
        <div className="mt-2 flex gap-2 overflow-x-auto">
          {fotos.map((f, n) => (
            <button key={f} type="button" data-evento="foto" onClick={() => ir(n)} aria-label={`Ver foto ${n + 1}`} className={`shrink-0 overflow-hidden rounded-xl border-2 ${n === i ? "border-tinta" : "border-transparent"}`}>
              <img src={f} alt="" loading="lazy" className="h-14 w-20 object-cover" />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
