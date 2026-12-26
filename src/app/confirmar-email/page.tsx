import Link from "next/link";
import { cookies } from "next/headers";
import { reenviarConfirmacao } from "@/app/acoes/conta";
import Botao from "@/components/Botao";

export const metadata = { title: "Confirme seu e-mail", robots: { index: false } };

export default async function ConfirmarEmail() {
  const email = (await cookies()).get("confirmar")?.value;
  return (
    <div className="mx-auto max-w-md space-y-4">
      <h1>Falta confirmar seu e-mail</h1>
      <div className="card space-y-3">
        <p>Enviamos um link {email ? <>para <strong className="break-all">{email}</strong></> : "para o seu e-mail"}. A conta só funciona depois que você clicar nele.</p>
        <ol className="list-decimal space-y-1 pl-5 text-sm">
          <li>Abra o seu e-mail. A mensagem vem de <strong>Supabase Auth</strong>, em inglês, com o título “Confirm your signup”.</li>
          <li>Não achou? Olhe em Spam e em Promoções.</li>
          <li>Clique em “Confirm your mail” e depois entre aqui com a sua senha.</li>
        </ol>
        {email && (
          <form action={reenviarConfirmacao}><Botao className="btn-2 w-full">Reenviar o e-mail</Botao></form>
        )}
        <Link href="/entrar" className="btn-1 w-full">Já confirmei, quero entrar</Link>
      </div>
    </div>
  );
}
