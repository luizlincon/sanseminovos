"use server";
import { z } from "zod";
import { conferir, exigirAdmin, voltar } from "@/lib/sessao";

async function rpc(nome: string, args: Record<string, unknown>) {
  const { sb } = await exigirAdmin();
  await conferir(await sb.rpc(nome, args), "/admin");
  await voltar("/admin", "Decisão registrada.");
}
const id = (v: string) => z.uuid().parse(v);
const motivo = (f: FormData) => String(f.get("motivo") ?? "").slice(0, 300);
const sim = (f: FormData) => f.get("decisao") === "sim";

export async function decidirVendedor(v: string, f: FormData) { await rpc("decidir_vendedor", { p_id: id(v), p_aprovar: sim(f), p_motivo: motivo(f) }); }
export async function banir(v: string, f: FormData) { await rpc("banir_vendedor", { p_id: id(v), p_motivo: motivo(f) }); }
export async function moderarAnuncio(a: string, f: FormData) { await rpc("moderar_anuncio", { p_id: id(a), p_remover: f.get("decisao") === "remover", p_motivo: motivo(f) }); }
export async function resolverDenuncia(d: string, f: FormData) { await rpc("resolver_denuncia", { p_id: id(d), p_procedente: sim(f), p_motivo: motivo(f) }); }
export async function salvarReferencia(f: FormData) {
  const { sb } = await exigirAdmin();
  const p = z.object({ marca: z.string().trim().min(2), modelo: z.string().trim().min(1), ano: z.coerce.number().int(), valor: z.coerce.number().positive(), fonte: z.string().trim().min(3) }).safeParse(Object.fromEntries(f));
  if (!p.success) await voltar("/admin", "Preencha todos os campos da referência.", "erro");
  await conferir(await sb.from("referencias_preco").upsert(p.data!, { onConflict: "marca,modelo,ano" }), "/admin");
  await voltar("/admin", "Referência salva.");
}
