import Link from "next/link";
import { sair } from "@/app/acoes/conta";
import { exigirLogin } from "@/lib/sessao";

export const metadata = { robots: { index: false } };

export default async function Painel({ children }: { children: React.ReactNode }) {
  await exigirLogin();
  return (
    <>
      <nav className="mb-5 grid grid-cols-3 gap-1.5 sm:flex sm:flex-wrap sm:gap-2" aria-label="Painel">
        {[["/painel", "Hoje"], ["/painel/crm", "Clientes"], ["/painel/visitas", "Visitas"], ["/mensagens", "Chat"], ["/painel/anuncios", "Anúncios"], ["/painel/desempenho", "Desempenho"], ["/painel/whatsapp", "WhatsApp"], ["/painel/loja", "Loja"]].map(([h, t]) => <Link key={h} href={h} className="chip justify-center px-1 text-[13px] sm:px-4 sm:text-sm">{t}</Link>)}
        <form action={sair} className="col-span-3 flex justify-end sm:ml-auto"><button className="chip">Sair</button></form>
      </nav>
      {children}
    </>
  );
}
