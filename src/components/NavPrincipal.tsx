"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import Icone, { type NomeIcone } from "./Icone";

const ITENS: [string, string, NomeIcone][] = [
  ["/", "Início", "inicio"],
  ["/#explorar", "Explorar", "explorar"],
  ["/painel/anuncios/novo", "Anunciar", "anunciar"],
  ["/mensagens", "Chat", "chat"],
  ["/entrar/conta", "Conta", "conta"],
];

/** Barra flutuante do celular: os cinco destinos principais, sempre no mesmo lugar. */
export default function NavPrincipal() {
  const rota = usePathname() ?? "";
  const aqui = (h: string) => (h === "/" ? rota === "/" : h !== "/#explorar" && rota.startsWith(h));
  return (
    <nav aria-label="Principal" className="barra-inferior grid-cols-5 md:hidden">
      {ITENS.map(([h, t, i]) => (
        <Link key={h} href={h} aria-current={aqui(h) ? "page" : undefined} className={`barra-item ${aqui(h) ? "barra-item-on" : ""}`}>
          {i === "anunciar" ? <span className="barra-anunciar"><Icone nome={i} /></span> : <Icone nome={i} />}{t}
        </Link>
      ))}
    </nav>
  );
}
