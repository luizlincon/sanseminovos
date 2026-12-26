import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import Aviso from "@/components/Aviso";
import { MARCA, SITE, CIDADE_PADRAO } from "@/lib/marca";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: `${MARCA} — carros e motos seminovos em ${CIDADE_PADRAO}`, template: `%s · ${MARCA}` },
  description: `Carros e motos seminovos em ${CIDADE_PADRAO}, com vendedor identificado e contato direto pelo WhatsApp.`,
  openGraph: { siteName: MARCA, locale: "pt_BR", type: "website" },
};
export const viewport: Viewport = { themeColor: "#ffffff" };

export default async function Layout({ children }: { children: React.ReactNode }) {
  let aviso: { texto: string; tipo: string } | null = null;
  try {
    aviso = JSON.parse((await cookies()).get("aviso")?.value ?? "null");
  } catch {}
  return (
    <html lang="pt-BR">
      <body className="min-h-dvh pb-20 font-sans md:pb-0">
        <header className="sticky top-0 z-20 border-b border-linha bg-white/75 backdrop-blur-xl">
          <nav className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-4">
            <Link href="/" className="grid min-h-11 place-items-center text-lg font-semibold tracking-tight">{MARCA}</Link>
            <Link href="/favoritos" className="grid min-h-11 place-items-center px-2 text-sm md:hidden">Favoritos</Link>
            <div className="hidden items-center gap-1 text-sm md:flex">
              <Link href="/comparar" className="grid min-h-11 place-items-center px-2">Comparar</Link>
              <Link href="/financiamento" className="grid min-h-11 place-items-center px-2">Financiamento</Link>
              <Link href="/mensagens" className="grid min-h-11 place-items-center px-2">Chat</Link>
              <Link href="/favoritos" className="grid min-h-11 place-items-center px-2">Favoritos</Link>
              <Link href="/painel" className="btn-2">Meu painel</Link>
            </div>
          </nav>
        </header>
        {aviso && <Aviso texto={String(aviso.texto)} tipo={aviso.tipo} />}
        <main className="mx-auto max-w-6xl px-4 py-6">{children}</main>
        <footer className="mx-auto max-w-6xl px-4 py-10 text-sm text-suave">
          <p>Nunca pague sinal sem ver o veículo e conferir a documentação. · <Link href="/privacidade" className="underline">Privacidade</Link></p>
        </footer>
        <nav aria-label="Principal" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-linha bg-white pb-[env(safe-area-inset-bottom)] text-xs md:hidden">
          {[["/", "Buscar"], ["/comparar", "Comparar"], ["/financiamento", "Financiar"], ["/mensagens", "Chat"], ["/painel", "Painel"]].map(([h, t]) => (
            <Link key={h} href={h} className="grid min-h-14 place-items-center font-medium">{t}</Link>
          ))}
        </nav>
      </body>
    </html>
  );
}
