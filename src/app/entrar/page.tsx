import { cadastrar, entrar, recuperar } from "@/app/acoes/conta";
import Botao from "@/components/Botao";
import Mascara from "@/components/Mascara";

export const metadata = { title: "Entrar", robots: { index: false } };

export default async function Entrar({ searchParams }: { searchParams: Promise<{ volta?: string }> }) {
  const { volta } = await searchParams;
  const campo = (nome: string, rotulo: string, type: string, auto: string) => (
    <label className="rotulo">{rotulo}<input name={nome} type={type} autoComplete={auto} required minLength={type === "password" ? 8 : 2} className="campo" /></label>
  );
  return (
    <div className="mx-auto max-w-md space-y-4">
      <h1>Entrar</h1>
      <form action={entrar} className="card space-y-3">
        <input type="hidden" name="volta" value={volta ?? ""} />
        {campo("email", "E-mail", "email", "email")}{campo("senha", "Senha", "password", "current-password")}
        <Botao className="btn-1 w-full">Entrar</Botao>
      </form>
      <details className="card">
        <summary className="min-h-11 cursor-pointer font-medium">Criar conta grátis</summary>
        <form action={cadastrar} className="mt-3 space-y-3">
          <input type="hidden" name="volta" value={volta ?? ""} />
          {campo("nome", "Seu nome", "text", "name")}{campo("email", "E-mail", "email", "email")}<label className="rotulo">WhatsApp com DDD<Mascara tipo="telefone" name="telefone" autoComplete="tel" required /></label>
          {campo("senha", "Senha (8 ou mais, com letras e números)", "password", "new-password")}{campo("confirmar", "Repita a senha", "password", "new-password")}
          <input name="site" tabIndex={-1} autoComplete="off" aria-hidden="true" className="sr-only" />
          <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" name="termos" required className="size-5" />Li e aceito a política de privacidade.</label>
          <Botao className="btn-1 w-full">Criar conta</Botao>
        </form>
      </details>
      <details className="card">
        <summary className="min-h-11 cursor-pointer font-medium">Esqueci a senha</summary>
        <form action={recuperar} className="mt-3 space-y-3">{campo("email", "E-mail", "email", "email")}<Botao className="btn-2">Enviar link</Botao></form>
      </details>
    </div>
  );
}
