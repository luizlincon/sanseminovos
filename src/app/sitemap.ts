import type { MetadataRoute } from "next";
import { SITE } from "@/lib/marca";
import { publico } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const sb = publico();
  const [a, v] = await Promise.all([
    sb.from("anuncios").select("id, marca, cidade, atualizado_em").eq("status", "ativo").limit(1000),
    sb.from("vendedores").select("slug").eq("status", "aprovado").limit(1000),
  ]);
  const buscas = new Set((a.data ?? []).flatMap((x) => [`/?marca=${encodeURIComponent(x.marca)}`, `/?cidade=${encodeURIComponent(x.cidade)}`]));
  return [
    { url: SITE },
    ...[...buscas].map((u) => ({ url: SITE + u })),
    ...(a.data ?? []).map((x) => ({ url: `${SITE}/anuncio/${x.id}`, lastModified: x.atualizado_em })),
    ...(v.data ?? []).map((x) => ({ url: `${SITE}/loja/${x.slug}` })),
  ];
}
