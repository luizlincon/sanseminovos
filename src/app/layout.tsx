import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import Aviso from "@/components/Aviso";
import InstalarApp from "@/components/InstalarApp";
import { MARCA, SITE, CIDADE_PADRAO } from "@/lib/marca";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: `${MARCA} — carros e motos seminovos em ${CIDADE_PADRAO}`, template: `%s · ${MARCA}` },
  description: `Carros e motos seminovos em ${CIDADE_PADRAO}, com vendedor identificado e contato direto pelo WhatsApp.`,
  openGraph: { siteName: MARCA, locale: "pt_BR", type: "website" },
  appleWebApp: { capable: true, title: MARCA, statusBarStyle: "black-translucent" },
  icons: { apple: "/icons/apple-touch-icon.png" },
};
export const viewport: Viewport = { themeColor: "#171512", width: "device-width", initialScale: 1, viewportFit: "cover" };

export default async function Layout({ children }: { children: React.ReactNode }) {
  let aviso: { texto: string; tipo: string } | null = null;
  try {
    aviso = JSON.parse((await cookies()).get("aviso")?.value ?? "null");
  } catch {}
  return (
    <html lang="pt-BR">
      <body className="min-h-dvh pb-24 font-sans md:pb-0">
        <header className="sticky top-0 z-20 bg-tinta text-white shadow-[0_2px_14px_rgba(23,21,18,.25)]">
          <nav className="mx-auto flex min-h-14 max-w-7xl items-center justify-between gap-2 px-4 pt-[env(safe-area-inset-top)]">
            <Link href="/" className="flex min-h-11 items-center whitespace-nowrap text-xl font-extrabold tracking-[-0.02em]" aria-label={MARCA}>San&nbsp;<span className="text-[#ff4d6a]">Seminovos</span></Link>
            <Link href="/favoritos" className="grid min-h-11 place-items-center px-2 text-sm font-medium md:hidden">Favoritos</Link>
            <div className="hidden items-center gap-1 text-sm md:flex">
              <Link href="/comparar" className="grid min-h-11 place-items-center px-2">Comparar</Link>
              <Link href="/financiamento" className="grid min-h-11 place-items-center px-2">Financiamento</Link>
              <Link href="/mensagens" className="grid min-h-11 place-items-center px-2">Chat</Link>
              <Link href="/favoritos" className="grid min-h-11 place-items-center px-2">Favoritos</Link>
              <Link href="/alertas" className="grid min-h-11 place-items-center px-2">Alertas</Link>
              <Link href="/painel" className="btn-1">Meu painel</Link>
            </div>
          </nav>
        </header>
        {aviso && <Aviso texto={String(aviso.texto)} tipo={aviso.tipo} />}
        <main className="mx-auto w-full max-w-7xl px-3 py-5 sm:px-4 sm:py-6">{children}</main>
        <InstalarApp />
        <footer className="mx-auto max-w-7xl px-4 py-10 text-sm text-suave">
          <p>Nunca pague sinal sem ver o veículo e conferir a documentação. · <Link href="/privacidade" className="underline">Privacidade</Link></p>
        </footer>
        <nav aria-label="Principal" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-linha bg-papel/95 pb-[env(safe-area-inset-bottom)] text-xs shadow-[0_-2px_14px_rgba(60,45,20,.12)] backdrop-blur md:hidden">
          {[["/", "Buscar"], ["/comparar", "Comparar"], ["/financiamento", "Financiar"], ["/mensagens", "Chat"], ["/painel", "Painel"]].map(([h, t]) => (
            <Link key={h} href={h} className="grid min-h-14 place-items-center font-semibold">{t}</Link>
          ))}
        </nav>
      </body>
    </html>
  );
}
