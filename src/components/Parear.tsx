"use client";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { conferirConexao, parear } from "@/app/acoes/whatsapp";

export default function Parear() {
  const router = useRouter();
  const [qr, setQr] = useState<string | null>(null);
  const [erro, setErro] = useState("");
  const [indo, iniciar] = useTransition();
  useEffect(() => {
    if (!qr) return;
    let n = 0;
    const t = setInterval(async () => {
      if (await conferirConexao()) { setQr(null); router.refresh(); }
      else if (++n > 15) { setQr(null); setErro("O código expirou. Gere outro."); }
    }, 4000);
    return () => clearInterval(t);
  }, [qr, router]);
  return (
    <div className="space-y-2">
      <button type="button" className="btn-1" disabled={indo}
        onClick={() => iniciar(async () => { const r = await parear(); setErro(r.erro ?? ""); setQr(r.qr ?? null); if (!r.qr && !r.erro) router.refresh(); })}>
        {indo ? "Gerando…" : "Conectar por QR Code"}
      </button>
      {qr && <div><img src={qr} alt="QR Code para conectar o WhatsApp" className="size-64" /><p className="text-sm text-suave">No celular: WhatsApp → Aparelhos conectados → Conectar um aparelho.</p></div>}
      {erro && <p role="alert" className="text-sm text-marca-escura">{erro}</p>}
    </div>
  );
}
