"use server";
import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { conferir, exigirLogin, usuario, voltar } from "@/lib/sessao";
import { servico } from "@/lib/supabase/server";

import { TEXTO_CONSENTIMENTO } from "@/lib/textos";
const chaveTaxa = async () => {
  const h = await headers();
  // o proxy reverso de produção precisa sobrescrever x-real-ip
  return createHash("sha256").update(h.get("x-real-ip") ?? h.get("x-forwarded-for")?.split(",").pop()?.trim() ?? "local").digest("hex").slice(0, 32);
};

export async function registrarLead(dados: { anuncio: string; tipo: "whatsapp" | "simulacao" | "testdrive"; nome?: string; telefone?: string; aceito?: boolean }) {
  const p = z.object({
    anuncio: z.uuid(), tipo: z.enum(["whatsapp", "simulacao", "testdrive"]),
    nome: z.string().max(120).optional(), telefone: z.string().max(30).optional(), aceito: z.boolean().optional(),
  }).safeParse(dados);
  if (!p.success) return;
  const { user } = await usuario();
  const d = p.data;
  const identificado = d.aceito && d.nome && d.telefone;
  const { error } = await servico().rpc("registrar_lead", {
    p_anuncio: d.anuncio, p_tipo: d.tipo, p_chave_taxa: await chaveTaxa(), p_user: user?.id ?? null,
    p_nome: identificado ? d.nome : null, p_telefone: identificado ? d.telefone : null,
    p_consentimento: identificado ? TEXTO_CONSENTIMENTO : null,
  });
  if (error) console.error("registrar_lead falhou", error.code);
  return { ok: !error };
}

export async function denunciar(anuncio: string, form: FormData) {
  const r = await servico().rpc("registrar_denuncia", {
    p_anuncio: z.uuid().parse(anuncio), p_motivo: String(form.get("motivo")).slice(0, 60),
    p_detalhe: String(form.get("detalhe") ?? "").slice(0, 1000), p_chave_taxa: await chaveTaxa(),
  });
  await conferir(r, `/anuncio/${anuncio}`);
  await voltar(`/anuncio/${anuncio}`, "Denúncia recebida. Vamos analisar.");
}

export async function favoritar(anuncio: string) {
  const { sb, user } = await exigirLogin();
  const id = z.uuid().parse(anuncio);
  const { data } = await sb.from("favoritos").select("anuncio_id").eq("anuncio_id", id).maybeSingle();
  await conferir(data ? await sb.from("favoritos").delete().eq("anuncio_id", id) : await sb.from("favoritos").insert({ anuncio_id: id, user_id: user.id }), `/anuncio/${id}`);
  if (data) {
    await sb.from("alertas").update({ push_enviado_em: new Date().toISOString() })
      .eq("user_id", user.id).eq("anuncio_id", id).eq("tipo", "favorito_preco").is("push_enviado_em", null);
  }
  revalidatePath(`/anuncio/${id}`);
}

export async function avaliar(vendedor: string, slug: string, form: FormData) {
  const { sb } = await exigirLogin();
  await conferir(await sb.rpc("avaliar", { p_vendedor: z.uuid().parse(vendedor), p_nota: Number(form.get("nota")), p_comentario: String(form.get("comentario") ?? "").slice(0, 500) }), `/${slug}`);
  await voltar(`/${slug}`, "Avaliação enviada.");
}

/** "Tá bonito" 👌🏼: alterna o like e devolve o estado real do banco. */
export async function alternarTaBonito(anuncio: string) {
  const id = z.uuid().safeParse(anuncio);
  if (!id.success) return { erro: "Anúncio inválido" };
  const { sb, user } = await usuario();
  if (!user) return { precisaLogin: true as const };
  const { data, error } = await sb.rpc("alternar_ta_bonito", { p_anuncio: id.data });
  if (error) return { erro: error.message };
  const r = (data as { ativo: boolean; total: number }[] | null)?.[0];
  revalidatePath(`/anuncio/${id.data}`);
  return { ativo: !!r?.ativo, total: Number(r?.total ?? 0) };
}
