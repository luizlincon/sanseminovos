"use server";
import { z } from "zod";
import { conferir, exigirLogin } from "@/lib/sessao";

/** Só serviços de push conhecidos: o servidor vai chamar esse endereço depois. */
const HOSTS = [
  "fcm.googleapis.com",
  "updates.push.services.mozilla.com",
  "push.services.mozilla.com",
];
const endpointValido = (v: string) => {
  try {
    const u = new URL(v);
    return u.protocol === "https:" && (HOSTS.includes(u.hostname) || u.hostname.endsWith(".push.apple.com"));
  } catch {
    return false;
  }
};

const esquema = z.object({
  endpoint: z.string().max(1024).refine(endpointValido, "endpoint inválido"),
  p256dh: z.string().min(10).max(256),
  auth: z.string().min(5).max(128),
});

/** Guarda a assinatura deste aparelho. Consentimento é do navegador + clique em ativar. */
export async function salvarAssinaturaPush(dados: { endpoint: string; p256dh: string; auth: string }) {
  const { sb, user } = await exigirLogin();
  const p = esquema.safeParse(dados);
  if (!p.success) return { erro: "Não foi possível ativar os avisos neste aparelho." };
  const r = await sb.from("push_assinaturas").upsert(
    { user_id: user.id, ...p.data, atualizado_em: new Date().toISOString() },
    { onConflict: "endpoint" },
  );
  return r.error ? { erro: "Não foi possível ativar os avisos neste aparelho." } : {};
}

export async function apagarAssinaturaPush(endpoint: string) {
  const { sb, user } = await exigirLogin();
  await conferir(
    await sb.from("push_assinaturas").delete().eq("endpoint", z.string().max(1024).parse(endpoint)).eq("user_id", user.id),
    "/alertas",
  );
  return {};
}

/** A assinatura deste aparelho é do usuário logado? (aparelho compartilhado) */
export async function assinaturaEhMinha(endpoint: string) {
  const { sb, user } = await exigirLogin();
  const { data } = await sb.from("push_assinaturas").select("id")
    .eq("endpoint", z.string().max(1024).parse(endpoint)).eq("user_id", user.id).maybeSingle();
  return !!data;
}
