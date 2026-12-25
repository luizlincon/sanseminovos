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
      <body className="min-h-dvh font-sans">
        <header className="sticky top-0 z-20 border-b border-linha bg-white/75 backdrop-blur-xl">
          <nav className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-2 px-4">
            <Link href="/" className="grid min-h-11 place-items-center text-lg font-semibold tracking-tight">{MARCA}</Link>
            <div className="flex items-center gap-1 text-sm">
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
      </body>
    </html>
  );
}
