"use server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import * as fipe from "@/lib/fipe";
import { fichaDoFormulario } from "@/lib/ficha";
import { fipeConfere } from "@/lib/preco";
import { conferir, exigirVendedor, voltar } from "@/lib/sessao";
import { servico } from "@/lib/supabase/server";

async function meuAnuncio(id: string) {
  const { sb, vendedor } = await exigirVendedor();
  const { data } = await sb.from("anuncios").select("id, tipo, ano, marca, modelo").eq("id", z.uuid().parse(id)).eq("vendedor_id", vendedor.id).maybeSingle();
  if (!data) throw new Error("Anúncio não encontrado");
  return { sb, a: data };
}

export async function salvarFicha(id: string, form: FormData) {
  const { sb } = await meuAnuncio(id);
  const ficha = fichaDoFormulario(form);
  await conferir(await sb.from("anuncios").update({ ficha }).eq("id", id), `/painel/anuncios/${id}`);
  await voltar(`/painel/anuncios/${id}`, "Ficha do veículo salva.");
}

export async function opcoesFipe(id: string, marca?: string, modelo?: string): Promise<{ opcoes?: fipe.Opcao[]; erro?: string }> {
  const { a } = await meuAnuncio(id);
  try {
    if (marca && modelo) return { opcoes: (await fipe.anos(a.tipo, marca, modelo)).filter((o) => o.codigo.startsWith(`${a.ano}-`)) };
    if (marca) return { opcoes: await fipe.modelos(a.tipo, marca) };
    return { opcoes: await fipe.marcas(a.tipo) };
  } catch {
    return { erro: "A consulta FIPE não respondeu. Tente de novo em instantes." };
  }
}

export async function aplicarFipe(id: string, marca: string, modelo: string, ano: string): Promise<{ erro?: string }> {
  const { a } = await meuAnuncio(id);
  try {
    const r = await fipe.valor(a.tipo, marca, modelo, ano);
    if (r.ano !== a.ano) return { erro: "O ano escolhido é diferente do ano do anúncio." };
    if (!fipeConfere(a.marca, a.modelo, `${r.marca} ${r.modelo}`)) return { erro: "Essa FIPE é de outro veículo. Escolha a marca e o modelo deste anúncio." };
    const { error } = await servico().from("anuncios").update({ fipe_codigo: r.codigo, fipe_modelo: r.modelo, fipe_valor: r.valor, fipe_mes: r.mes }).eq("id", id);
    if (error) return { erro: "Não foi possível salvar." };
  } catch {
    return { erro: "A consulta FIPE não respondeu. Tente de novo em instantes." };
  }
  revalidatePath(`/painel/anuncios/${id}`);
  return {};
}
