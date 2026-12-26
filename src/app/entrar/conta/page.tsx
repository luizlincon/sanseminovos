import Link from "next/link";
import type { Metadata } from "next";
import { sair } from "@/app/acoes/conta";
import Icone, { type NomeIcone } from "@/components/Icone";
import { usuario } from "@/lib/sessao";

export const metadata: Metadata = { title: "Minha conta", robots: { index: false } };

const LINHAS: [string, string, NomeIcone][] = [
  ["/favoritos", "Favoritos", "favorito"],
  ["/visitas", "Minhas visitas", "visitas"],
  ["/alertas", "Alertas e buscas salvas", "alertas"],
  ["/mensagens", "Conversas", "chat"],
  ["/comparar", "Comparar veículos", "comparar"],
  ["/financiamento", "Financiamento", "financiar"],
  ["/painel", "Vender: meu painel", "anuncios"],
];

export default async function Conta() {
  const { user } = await usuario();
  return (
    <div className="mx-auto max-w-md space-y-3">
      <h1 className="text-2xl">Minha conta</h1>
      {user
        ? <p className="truncate text-sm text-suave">{user.email}</p>
        : <Link href="/entrar?volta=/entrar/conta" className="btn-1 w-full">Entrar ou criar conta</Link>}
      <ul className="card divide-y divide-linha p-0">
        {LINHAS.map(([h, t, i]) => (
          <li key={h}><Link href={h} className="flex min-h-12 items-center gap-3 px-4 font-semibold"><Icone nome={i} />{t}</Link></li>
        ))}
      </ul>
      {user && <form action={sair}><button className="btn-2 w-full">Sair da conta</button></form>}
    </div>
  );
}
