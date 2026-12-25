"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function PertoDeMim({ params, ativo }: { params: string; ativo: boolean }) {
  const router = useRouter();
  const [erro, setErro] = useState(false);
  function ir() {
    navigator.geolocation.getCurrentPosition(
      (p) => {
        const q = new URLSearchParams(params);
        // arredonda (~1 km): a URL pode ser compartilhada
        q.set("perto", `${p.coords.latitude.toFixed(2)},${p.coords.longitude.toFixed(2)}`);
        q.set("ordem", "distancia");
        if (!q.has("raio")) q.set("raio", "50");
        q.delete("pagina");
        router.push(`/?${q}`);
      },
      () => setErro(true),
    );
  }
  function desligar() {
    const q = new URLSearchParams(params);
    for (const k of ["perto", "raio", "pagina"]) q.delete(k);
    if (q.get("ordem") === "distancia") q.delete("ordem");
    router.push(`/?${q}`);
  }
  return <button type="button" onClick={ativo ? desligar : ir} aria-pressed={ativo} className={`chip ${ativo ? "chip-on" : ""}`}>{erro ? "Localização bloqueada" : "Perto de mim"}</button>;
}
