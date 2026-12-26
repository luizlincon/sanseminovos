import { ORIGENS, PAGAMENTOS, TEXTO_CONSENTIMENTO_BALCAO } from "@/lib/crm";
import Botao from "./Botao";
import Mascara from "@/components/Mascara";

export type Cliente = Record<string, string | number | null>;

export default function FormCliente({ acao, c }: { acao: (f: FormData) => void; c?: Cliente }) {
  const campo = (nome: string, rotulo: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="rotulo">{rotulo}<input name={nome} defaultValue={c?.[nome] ?? ""} className="campo" {...extra} /></label>
  );
  const sel = (nome: string, rotulo: string, ops: readonly (readonly [string, string])[]) => (
    <label className="rotulo">{rotulo}<select name={nome} defaultValue={String(c?.[nome] ?? ops[0][0])} className="campo">{ops.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
  );
  return (
    <form action={acao} className="card space-y-3">
      {campo("nome", "Nome", { required: true, autoComplete: "off" })}
      <label className="rotulo">WhatsApp com DDD<Mascara tipo="telefone" name="telefone" required defaultValue={c?.telefone ?? ""} /></label>
      {campo("interesse", "Veículo de interesse", { placeholder: "Onix 2022" })}
      <label className="rotulo">Orçamento (R$)<Mascara tipo="dinheiro" name="orcamento" defaultValue={c?.orcamento ?? ""} /></label>
      {sel("pagamento", "Pagamento", PAGAMENTOS)}
      {sel("origem", "Origem", ORIGENS)}
      <details><summary className="min-h-11 cursor-pointer text-sm font-medium">Troca, e-mail e cidade</summary>
        <div className="space-y-3">
          {campo("troca_modelo", "Veículo na troca")}{campo("troca_ano", "Ano da troca", { inputMode: "numeric", maxLength: 4 })}<label className="rotulo">Valor pretendido na troca<Mascara tipo="dinheiro" name="troca_valor" defaultValue={c?.troca_valor ?? ""} /></label>
          {campo("email", "E-mail", { type: "email" })}{campo("cidade", "Cidade")}
        </div>
      </details>
      {!c && <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" name="consentiu" className="size-5" />{TEXTO_CONSENTIMENTO_BALCAO}</label>}
      <Botao className="btn-1 w-full">Salvar cliente</Botao>
    </form>
  );
}
