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
        q.delete("pagina");
        router.push(`/?${q}`);
      },
      () => setErro(true),
    );
  }
  return <button type="button" onClick={ir} className={`chip ${ativo ? "chip-on" : ""}`}>{erro ? "Localização bloqueada" : "Perto de mim"}</button>;
}
