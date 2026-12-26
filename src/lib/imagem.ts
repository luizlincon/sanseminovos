import "server-only";
import { createHash } from "node:crypto";
import sharp from "sharp";
import { servico } from "./supabase/server";

type Uso = "veiculo" | "capa" | "logo";
const MINIMO: Record<Uso, [number, number]> = { veiculo: [800, 600], capa: [600, 200], logo: [200, 200] };

/**
 * Padrão de foto: valida o conteúdo, remove EXIF/GPS e gera WebP.
 * Veículo sai sempre 4:3 (1600x1200) sem cortar o carro (fundo desfocado), com miniatura para as listas.
 */
export async function salvarImagem(arquivo: File, pasta: string, uso: Uso = "veiculo") {
  if (arquivo.size > 8 * 1024 * 1024) throw new Error("Foto grande demais (máximo 8 MB)");
  const bruto = Buffer.from(await arquivo.arrayBuffer());
  const meta = await sharp(bruto, { limitInputPixels: 40_000_000 }).metadata().catch(() => null);
  if (!meta || !["jpeg", "png", "webp", "heif"].includes(meta.format ?? "")) throw new Error("Envie uma foto em JPG, PNG ou WebP");
  const base = await sharp(bruto, { limitInputPixels: 40_000_000 }).rotate().toBuffer({ resolveWithObject: true });
  const [w, h] = [base.info.width, base.info.height];
  const [mw, mh] = MINIMO[uso];
  // foto em pé também vale: compara lado maior e menor
  if (uso === "veiculo" ? Math.max(w, h) < mw || Math.min(w, h) < mh : w < mw || h < mh) {
    throw new Error(`Foto pequena demais: use pelo menos ${mw}x${mh}`);
  }
  let saida: Buffer;
  if (uso === "veiculo") {
    const frente = await sharp(base.data, { limitInputPixels: 40_000_000 }).resize(1600, 1200, { fit: "inside" }).toBuffer();
    saida = await sharp(base.data, { limitInputPixels: 40_000_000 }).resize(1600, 1200, { fit: "cover" }).blur(30).modulate({ brightness: 0.8 })
      .composite([{ input: frente }]).webp({ quality: 80 }).toBuffer();
  } else {
    const [lw, lh] = uso === "logo" ? [512, 512] : [1600, 534];
    saida = await sharp(base.data, { limitInputPixels: 40_000_000 }).resize(lw, lh, { fit: "cover" }).webp({ quality: 82 }).toBuffer();
  }
  const path = `${pasta}/${crypto.randomUUID()}.webp`;
  const bucket = servico().storage.from("fotos");
  const opcoes = { contentType: "image/webp", cacheControl: "31536000" };
  const { error } = await bucket.upload(path, saida, opcoes);
  if (error) throw new Error("Falha ao salvar a foto");
  if (uso === "veiculo") {
    const mini = await sharp(saida, { limitInputPixels: 40_000_000 }).resize(640, 480).webp({ quality: 72 }).toBuffer();
    if ((await bucket.upload(path.replace(/\.webp$/, "_m.webp"), mini, opcoes)).error) throw new Error("Falha ao salvar a foto");
  }
  return path;
}
export const hashArquivo = async (f: File) => createHash("sha256").update(Buffer.from(await f.arrayBuffer())).digest("hex");
export const arquivosDaFoto = (path: string) => [path, path.replace(/\.webp$/, "_m.webp")];
