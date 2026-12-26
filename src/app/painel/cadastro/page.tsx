import { cadastrarVendedor } from "@/app/acoes/vendedor";
import Botao from "@/components/Botao";
import TipoVendedor from "@/components/TipoVendedor";
import { NOMES_CIDADES } from "@/lib/cidades";
import Mascara from "@/components/Mascara";

export default function Cadastro() {
  return (
    <form action={cadastrarVendedor} className="card mx-auto max-w-lg space-y-3">
      <h1>Anuncie de graça</h1>
      <p className="text-suave">Conferimos os dados à mão antes de o primeiro anúncio aparecer. Podemos falar com você no WhatsApp informado.</p>
      <TipoVendedor />
      <label className="rotulo">Nome que aparece nos anúncios<input name="nome" required maxLength={80} className="campo" /></label>
      <label className="rotulo">Cidade<select name="cidade" className="campo">{NOMES_CIDADES.map((c) => <option key={c}>{c}</option>)}</select></label>
      <label className="rotulo">WhatsApp com DDD<Mascara tipo="telefone" name="whatsapp" required /></label>
      <Botao className="btn-1 w-full">Enviar para verificação</Botao>
    </form>
  );
}
