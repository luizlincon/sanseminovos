"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { alternarTaBonito } from "@/app/acoes/publico";

const FRASES = ["tá fino!", "tá chique!", "esse tá bonito!", "tá zero!", "caprichado!"];

/**
 * "Tá bonito" 👌🏼 — o like do San. Ao curtir, o emoji estoura do botão com
 * uma frase de lojista; ao desfazer, nada de festa. Contador é o real do
 * banco (otimista só até a resposta chegar). Visitante sem conta é convidado
 * a entrar: contador nunca é fingido.
 */
export default function BotaoTaBonito({ id, total: totalInicial, ativo: ativoInicial, logado, nome, grande, sobreFoto }: {
  id: string; total: number; ativo: boolean; logado: boolean; nome: string; grande?: boolean; sobreFoto?: boolean;
}) {
  const [ativo, setAtivo] = useState(ativoInicial);
  const [total, setTotal] = useState(totalInicial);
  const [reacao, setReacao] = useState<{ chave: number; frase: string } | null>(null);
  const [erro, setErro] = useState("");
  const ocupado = useRef(false);
  const contador = total > 0 ? ` · ${total.toLocaleString("pt-BR")}` : "";
  const classe = sobreFoto
    ? `inline-flex min-h-11 min-w-11 items-center justify-center gap-0.5 rounded-full px-2 text-xs font-extrabold shadow transition active:scale-95 ${ativo ? "bg-tinta text-white" : "bg-papel/95"}`
    : `relative inline-flex min-h-11 items-center justify-center gap-1.5 rounded-full border px-3 text-[13px] whitespace-nowrap sm:text-sm font-bold transition active:scale-95 ${
    ativo ? "border-tinta bg-tinta text-white" : "border-linha bg-papel hover:border-tinta/50"} ${grande ? "w-full px-5 text-[15px]" : ""}`;

  if (!logado) {
    return (
      <Link href={`/entrar?volta=/anuncio/${id}`} className={sobreFoto ? `${classe} absolute top-1.5 right-1.5` : classe} data-sobre-foto={sobreFoto || undefined}
        aria-label={`Entrar para dizer tá bonito em ${nome}`}>
        <span aria-hidden>👌🏼</span>{sobreFoto ? (total > 0 ? total.toLocaleString("pt-BR") : "") : ` Tá bonito${contador}`}
      </Link>
    );
  }

  async function alternar() {
    if (ocupado.current) return;
    ocupado.current = true;
    setErro("");
    const novoAtivo = !ativo;
    setAtivo(novoAtivo);
    setTotal((t) => Math.max(0, t + (novoAtivo ? 1 : -1)));
    if (novoAtivo) {
      const chave = Date.now();
      setReacao({ chave, frase: FRASES[Math.floor(Math.random() * FRASES.length)] });
      setTimeout(() => setReacao((r) => (r?.chave === chave ? null : r)), 1100);
    }
    try {
      const r = await alternarTaBonito(id);
      if ("erro" in r && r.erro) throw new Error(r.erro);
      if ("ativo" in r && r.ativo !== undefined && r.total !== undefined) { setAtivo(r.ativo); setTotal(r.total); }
    } catch (e) {
      setAtivo(!novoAtivo);
      setTotal((t) => Math.max(0, t + (novoAtivo ? -1 : 1)));
      setReacao(null);
      setErro(e instanceof Error ? e.message : "Não deu para registrar agora.");
    } finally {
      ocupado.current = false;
    }
  }

  return (
    <span className={`inline-flex ${sobreFoto ? "absolute top-1.5 right-1.5" : "relative"} ${grande ? "w-full" : ""}`} data-sobre-foto={sobreFoto || undefined}>
      <button type="button" onClick={alternar} aria-pressed={ativo} className={classe} data-sobre-foto={sobreFoto || undefined}
        aria-label={ativo ? `Desfazer tá bonito em ${nome}` : `Dizer tá bonito em ${nome}`}>
        <span aria-hidden className={ativo ? "ta-bonito-pop inline-block" : "inline-block"}>👌🏼</span>
        {sobreFoto ? (total > 0 ? total.toLocaleString("pt-BR") : "") : `Tá bonito${contador}`}
      </button>
      {reacao && (
        <span key={reacao.chave} aria-hidden className="pointer-events-none absolute inset-x-0 -top-2 z-10 flex justify-center">
          {[-34, -17, 0, 17, 34].map((x, i) => (
            <span key={i} className="ta-bonito-voa absolute text-xl" style={{ ["--x" as string]: `${x}px`, animationDelay: `${i * 45}ms` }}>👌🏼</span>
          ))}
          <span className="ta-bonito-frase absolute -top-7 rounded-full bg-tinta px-2.5 py-0.5 text-xs font-extrabold whitespace-nowrap text-white shadow">
            {reacao.frase}
          </span>
        </span>
      )}
      <span aria-live="polite" className="sr-only">{erro || (reacao ? reacao.frase : "")}</span>
      {erro && <span className="absolute top-full left-0 z-10 mt-1 w-48 text-xs font-medium text-marca">{erro}</span>}
    </span>
  );
}
