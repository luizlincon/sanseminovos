"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";

/** Recarrega os dados enquanto a aba está visível. */
export default function Atualizar({ segundos = 5 }: { segundos?: number }) {
  const router = useRouter();
  useEffect(() => {
    const t = setInterval(() => document.visibilityState === "visible" && router.refresh(), segundos * 1000);
    return () => clearInterval(t);
  }, [router, segundos]);
  return null;
}
