"use client";
import { useEffect, useState } from "react";
import { apagarAssinaturaPush, assinaturaEhMinha, salvarAssinaturaPush } from "@/app/acoes/push";

const chavePublica = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
const paraBytes = (base64: string) => {
  const resto = "=".repeat((4 - (base64.length % 4)) % 4);
  const bruto = atob((base64 + resto).replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(bruto, (c) => c.charCodeAt(0));
};

/** Opt-in explícito de push. No iPhone só funciona com o app na tela de início. */
export default function AtivarPush({ contexto }: { contexto: string }) {
  const [estado, setEstado] = useState<"carregando" | "desligado" | "ligado" | "negado" | "sem-suporte" | "sem-chave">("carregando");
  const [erro, setErro] = useState("");

  useEffect(() => {
    (async () => {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        setEstado("sem-suporte"); return;
      }
      if (!chavePublica) { setEstado("sem-chave"); return; }
      if (Notification.permission === "denied") { setEstado("negado"); return; }
      const registro = await navigator.serviceWorker.ready.catch(() => null);
      const assinatura = await registro?.pushManager.getSubscription().catch(() => null);
      // aparelho compartilhado: assinatura de outra conta não conta como minha
      const minha = assinatura ? await assinaturaEhMinha(assinatura.endpoint).catch(() => false) : false;
      setEstado(minha ? "ligado" : "desligado");
    })();
  }, []);

  async function ligar() {
    setErro("");
    try {
      const permissao = await Notification.requestPermission();
      if (permissao !== "granted") { setEstado(permissao === "denied" ? "negado" : "desligado"); return; }
      const registro = await navigator.serviceWorker.ready;
      const antiga = await registro.pushManager.getSubscription().catch(() => null);
      if (antiga && !(await assinaturaEhMinha(antiga.endpoint).catch(() => false))) {
        await antiga.unsubscribe().catch(() => {}); // era de outra conta neste aparelho
      }
      const assinatura = await registro.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: paraBytes(chavePublica!),
      });
      const json = assinatura.toJSON();
      const r = await salvarAssinaturaPush({
        endpoint: json.endpoint ?? "",
        p256dh: json.keys?.p256dh ?? "",
        auth: json.keys?.auth ?? "",
      });
      if (r.erro) { setErro(r.erro); await assinatura.unsubscribe().catch(() => {}); return; }
      setEstado("ligado");
    } catch {
      setErro("Não foi possível ativar neste aparelho. No iPhone, instale o app na tela de início e abra pelo ícone.");
    }
  }
  async function desligar() {
    const registro = await navigator.serviceWorker.ready.catch(() => null);
    const assinatura = await registro?.pushManager.getSubscription().catch(() => null);
    if (assinatura) {
      await apagarAssinaturaPush(assinatura.endpoint);
      await assinatura.unsubscribe().catch(() => {});
    }
    setEstado("desligado");
  }

  if (estado === "carregando") return null;
  return (
    <div className="rounded-2xl bg-fundo p-4">
      <p className="font-bold">Avisos no celular</p>
      <p className="mt-1 text-sm text-suave">{contexto}</p>
      {estado === "sem-chave" && <p className="mt-2 text-sm text-suave">Avisos no celular ainda não estão ligados neste ambiente. Os alertas continuam aparecendo aqui no site.</p>}
      {estado === "sem-suporte" && <p className="mt-2 text-sm text-suave">Este navegador não recebe push. No iPhone, adicione o app à tela de início e abra pelo ícone; no Android, instale pelo botão do site.</p>}
      {estado === "negado" && <p className="mt-2 text-sm text-suave">Notificações bloqueadas no navegador. Para receber, libere nas configurações do site/aparelho.</p>}
      {erro && <p role="alert" className="mt-2 text-sm text-marca-escura">{erro}</p>}
      {estado === "desligado" && <button className="btn-1 mt-3" onClick={ligar}>Ativar avisos neste aparelho</button>}
      {estado === "ligado" && (
        <p className="mt-3 flex flex-wrap items-center gap-2 text-sm">
          <span className="selo-verificado">Avisos ligados neste aparelho</span>
          <button className="chip" onClick={desligar}>Desligar</button>
        </p>
      )}
    </div>
  );
}
