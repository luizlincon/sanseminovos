import "server-only";
import sharp from "sharp";
import { servico } from "./supabase/server";

/** Reprocessa a imagem: valida o conteúdo, remove EXIF/GPS e converte para WebP. */
export async function salvarImagem(arquivo: File, pasta: string) {
  if (arquivo.size > 8 * 1024 * 1024) throw new Error("Foto grande demais (máximo 8 MB)");
  const entrada = sharp(Buffer.from(await arquivo.arrayBuffer()), { limitInputPixels: 40_000_000 });
  const meta = await entrada.metadata().catch(() => null);
  if (!meta || !["jpeg", "png", "webp", "heif"].includes(meta.format ?? "")) throw new Error("Envie uma foto em JPG, PNG ou WebP");
  if ((meta.width ?? 0) < 400 || (meta.height ?? 0) < 300) throw new Error("Foto muito pequena: use uma foto real do veículo");
  const saida = await entrada.rotate().resize(1600, 1600, { fit: "inside", withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
  const path = `${pasta}/${crypto.randomUUID()}.webp`;
  const { error } = await servico().storage.from("fotos").upload(path, saida, { contentType: "image/webp", cacheControl: "31536000" });
  if (error) throw new Error("Falha ao salvar a foto");
  return path;
}
