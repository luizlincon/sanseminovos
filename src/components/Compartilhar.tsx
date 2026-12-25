"use client";
import { useState } from "react";

export default function Compartilhar({ titulo }: { titulo: string }) {
  const [copiado, setCopiado] = useState(false);
  async function ir() {
    if (navigator.share) await navigator.share({ title: titulo, url: location.href }).catch(() => {});
    else { await navigator.clipboard.writeText(location.href); setCopiado(true); }
  }
  return <button type="button" onClick={ir} className="btn-2">{copiado ? "Link copiado" : "Compartilhar"}</button>;
}
