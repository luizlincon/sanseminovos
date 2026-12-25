"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { enviarFoto } from "@/app/acoes/vendedor";

async function comprimir(f: File): Promise<File> {
  try {
    const img = await createImageBitmap(f, { imageOrientation: "from-image" });
    const escala = Math.min(1, 1600 / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * escala);
    c.height = Math.round(img.height * escala);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    const blob = await new Promise<Blob | null>((r) => c.toBlob(r, "image/jpeg", 0.82));
    return blob ? new File([blob], "foto.jpg", { type: "image/jpeg" }) : f;
  } catch {
    return f; // o servidor valida de qualquer forma
  }
}

export default function EnviarFotos({ anuncio }: { anuncio: string }) {
  const router = useRouter();
  const [previas, setPrevias] = useState<string[]>([]);
  const [msg, setMsg] = useState("");
  async function escolher(e: React.ChangeEvent<HTMLInputElement>) {
    const input = e.currentTarget;
    const arquivos = [...(input.files ?? [])].slice(0, 20);
    if (!arquivos.length) return;
    const urls = arquivos.map((f) => URL.createObjectURL(f));
    setPrevias(urls);
    const erros: string[] = [];
    for (const [i, f] of arquivos.entries()) {
      setMsg(`Enviando ${i + 1} de ${arquivos.length}…`);
      const form = new FormData();
      form.set("foto", await comprimir(f));
      try {
        const r = await enviarFoto(anuncio, form);
        if (r.erro) erros.push(`${f.name}: ${r.erro}`);
      } catch {
        erros.push(`${f.name}: falha de conexão, tente de novo`);
      }
    }
    urls.forEach(URL.revokeObjectURL);
    setPrevias([]);
    input.value = "";
    setMsg(erros.join(" · "));
    router.refresh();
  }
  return (
    <div className="space-y-2">
      <label className="btn-2 w-full">Adicionar fotos<input type="file" accept="image/*" multiple onChange={escolher} className="sr-only" /></label>
      {previas.length > 0 && <div className="flex gap-2 overflow-x-auto">{previas.map((p) => <img key={p} src={p} alt="Prévia" className="h-20 w-28 rounded-xl object-cover opacity-60" />)}</div>}
      {msg && <p role="status" className="text-sm">{msg}</p>}
    </div>
  );
}
