"use client";
import { useState } from "react";

export default function Compartilhar({ titulo, url }: { titulo: string; url?: string }) {
  const [aviso, setAviso] = useState("");
  async function ir() {
    const link = url ? new URL(url, location.origin).href : location.href;
    if (navigator.share) return void navigator.share({ title: titulo, url: link }).catch(() => {});
    try {
      await navigator.clipboard.writeText(link);
      setAviso("Link copiado");
    } catch {
      window.prompt("Copie o link:", link);
    }
  }
  return <button type="button" onClick={ir} className="btn-2">{aviso || "Compartilhar"}</button>;
}
