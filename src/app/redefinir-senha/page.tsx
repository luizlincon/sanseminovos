import { redefinir } from "@/app/acoes/conta";
import Botao from "@/components/Botao";

export default function Redefinir() {
  return (
    <form action={redefinir} className="card mx-auto max-w-md space-y-3">
      <h2>Nova senha</h2>
      <label className="rotulo">Senha<input name="senha" type="password" autoComplete="new-password" minLength={8} required className="campo" /></label>
      <Botao>Salvar</Botao>
    </form>
  );
}
