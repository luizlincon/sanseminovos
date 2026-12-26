"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";
import { sair } from "@/app/acoes/conta";
import { apagarAssinaturaPush } from "@/app/acoes/push";
import Icone from "./Icone";

export type Contadores = { hoje: number; clientes: number; chat: number; visitas: number };
const ITENS: [string, string, keyof Contadores | null][] = [
  ["/painel", "Hoje", "hoje"],
  ["/painel/crm", "Clientes", "clientes"],
  ["/painel/anuncios", "Anúncios", null],
  ["/mensagens", "Chat", "chat"],
  ["/painel/visitas", "Visitas", "visitas"],
  ["/painel/desempenho", "Desempenho", null],
  ["/painel/whatsapp", "WhatsApp", null],
  ["/painel/loja", "Minha loja", null],
];
const ativo = (path: string, href: string) =>
  href === "/painel" ? path === "/painel" : path === href || path.startsWith(`${href}/`);
const numero = ({ contadores, chave }: { contadores: Contadores; chave: keyof Contadores | null }) =>
  chave && contadores[chave] > 0 ? (
    <span className="ml-auto rounded-full bg-marca px-2 py-0.5 text-xs font-extrabold text-white" aria-label={`${contadores[chave]} pendências`}>
      {contadores[chave]}
    </span>
  ) : null;

/** Sair desliga o push deste aparelho antes: aviso de cliente não fica para o próximo login. */
function BotaoSair({ className }: { className: string }) {
  async function clicar() {
    try {
      const registro = await navigator.serviceWorker?.ready.catch(() => null);
      const assinatura = await registro?.pushManager.getSubscription().catch(() => null);
      if (assinatura) {
        await apagarAssinaturaPush(assinatura.endpoint).catch(() => {});
        await assinatura.unsubscribe().catch(() => {});
      }
    } catch { /* sair mesmo assim */ }
    await sair();
  }
  return <button type="button" className={className} onClick={clicar}>Sair</button>;
}

/** Sidebar preta no desktop, navegação inferior no celular. */
export default function NavPainel({ loja, seloLoja, contadores }: { loja: string; seloLoja: string; contadores: Contadores }) {
  const path = usePathname() ?? "";
  const mais = useRef<HTMLDetailsElement>(null);
  useEffect(() => { if (mais.current) mais.current.open = false; }, [path]);
  return (
    <>
      <aside className="sticky top-20 hidden h-fit rounded-[26px] bg-tinta p-4 text-white lg:block" aria-label="Painel do vendedor">
        <img src="/logo-san-seminovos-branca.png" alt="San Seminovos" className="mb-3 h-7 w-auto px-2" />
        <p className="px-2 text-lg leading-tight font-extrabold">{loja}</p>
        <p className="mt-1 px-2"><span className="selo-verificado">{seloLoja}</span></p>
        <div className="mt-4 grid gap-2">
          <Link href="/painel/anuncios/novo" className="btn-1 w-full">+ Anunciar veículo</Link>
          <Link href="/painel/crm/novo" className="btn w-full border border-white/30 text-white hover:bg-white/10">+ Novo cliente</Link>
        </div>
        <nav className="mt-4 grid gap-1">
          {ITENS.map(([href, rotulo, chave]) => (
            <Link key={href} href={href} aria-current={ativo(path, href) ? "page" : undefined}
              className={`flex min-h-11 items-center rounded-full px-4 font-semibold transition ${ativo(path, href) ? "bg-papel text-tinta" : "text-white/85 hover:bg-white/10"}`}>
              {rotulo}{numero({ contadores, chave })}
            </Link>
          ))}
        </nav>
        <div className="mt-4 border-t border-white/15 pt-3">
          <BotaoSair className="flex min-h-11 w-full items-center rounded-full px-4 font-semibold text-white/85 hover:bg-white/10" />
        </div>
      </aside>

      {/* celular: barra inferior do painel, por cima da barra geral */}
      <nav aria-label="Painel do vendedor" data-nav-painel className="barra-inferior z-40 grid-cols-6 lg:hidden">
        <Link href="/" className="barra-item"><Icone nome="inicio" />Início</Link>
        {ITENS.slice(0, 4).map(([href, rotulo, chave], n) => (
          <Link key={href} href={href} aria-current={ativo(path, href) ? "page" : undefined}
            className={`barra-item relative ${ativo(path, href) ? "barra-item-on" : ""}`}>
            <Icone nome={(["hoje", "clientes", "anuncios", "chat"] as const)[n]} />
            {rotulo}
            {chave && contadores[chave] > 0 && (
              <span className="absolute top-0 right-0 rounded-full bg-marca px-1.5 text-[10px] font-extrabold text-white">{contadores[chave]}</span>
            )}
          </Link>
        ))}
        <details ref={mais} className="relative">
          <summary className="barra-item list-none [&::-webkit-details-marker]:hidden"><Icone nome="mais" />Mais</summary>
          <div className="absolute right-2 bottom-16 grid w-56 gap-1 rounded-[22px] border border-linha bg-papel p-2 shadow-xl">
            <Link href="/painel/anuncios/novo" className="btn-1 w-full">+ Anunciar veículo</Link>
            <Link href="/painel/crm/novo" className="btn-2 w-full">+ Novo cliente</Link>
            {ITENS.slice(4).map(([href, rotulo, chave]) => (
              <Link key={href} href={href} className={`flex min-h-11 items-center rounded-full px-4 font-semibold ${ativo(path, href) ? "bg-tinta text-white" : "hover:bg-fundo"}`}>
                {rotulo}{numero({ contadores, chave })}
              </Link>
            ))}
            <BotaoSair className="flex min-h-11 w-full items-center rounded-full px-4 font-semibold hover:bg-fundo" />
          </div>
        </details>
      </nav>
    </>
  );
}
