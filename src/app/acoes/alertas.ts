"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { conferir, exigirLogin, voltar } from "@/lib/sessao";

const CHAVES = ["q", "tipo", "marca", "de", "ate", "anode", "anoate", "km", "cidade", "vendedor"] as const;

/** Guarda a busca com alerta. Só os filtros da vitrine entram, com tamanho limitado. */
export async function salvarBusca(form: FormData) {
  const { sb, user } = await exigirLogin();
  let bruto: Record<string, unknown> = {};
  try {
    bruto = JSON.parse(String(form.get("filtros") ?? "{}")) as Record<string, unknown>;
  } catch {
    await voltar("/", "Não foi possível salvar essa busca.", "erro");
  }
  const filtros: Record<string, string> = {};
  for (const k of CHAVES) {
    const v = String(bruto[k] ?? "").trim().slice(0, 60);
    if (v) filtros[k] = v;
  }
  if (!Object.keys(filtros).length) await voltar("/", "Escolha pelo menos um filtro para salvar a busca.", "erro");
  const nome = String(form.get("nome") ?? "").trim().slice(0, 120)
    || [filtros.q, filtros.marca, filtros.tipo === "moto" ? "Motos" : filtros.tipo === "carro" ? "Carros" : "",
      filtros.ate ? `até R$ ${filtros.ate}` : "", filtros.cidade].filter(Boolean).join(" · ")
    || "Minha busca";
  const { count } = await sb.from("buscas_salvas").select("id", { count: "exact", head: true }).eq("user_id", user.id);
  if ((count ?? 0) >= 20) await voltar("/alertas", "Você já tem 20 buscas salvas. Apague uma para salvar outra.", "erro");
  await conferir(await sb.from("buscas_salvas").insert({ user_id: user.id, nome, filtros }), "/");
  await voltar("/alertas", "Busca salva. Avisamos aqui (e no push, se você ativar) quando aparecer veículo que casa.");
}

export async function alternarAlertaBusca(id: string, alerta: boolean) {
  const { sb, user } = await exigirLogin();
  await conferir(
    await sb.from("buscas_salvas").update({ alerta }).eq("id", z.uuid().parse(id)).eq("user_id", user.id),
    "/alertas",
  );
  if (!alerta) {
    // desligou: o que já estava na fila não sai
    await conferir(
      await sb.from("alertas").update({ push_enviado_em: new Date().toISOString() })
        .eq("user_id", user.id).eq("busca_id", id).is("push_enviado_em", null),
      "/alertas",
    );
  }
  revalidatePath("/alertas");
}

export async function apagarBusca(id: string) {
  const { sb, user } = await exigirLogin();
  await conferir(
    await sb.from("buscas_salvas").delete().eq("id", z.uuid().parse(id)).eq("user_id", user.id),
    "/alertas",
  );
  await voltar("/alertas", "Busca apagada. Você não recebe mais alerta dela.");
}

export async function lerAlertas() {
  const { sb, user } = await exigirLogin();
  await conferir(
    await sb.from("alertas").update({ lida_em: new Date().toISOString() }).eq("user_id", user.id).is("lida_em", null),
    "/alertas",
  );
  revalidatePath("/alertas");
}
