import { CARROCERIAS, CORES, DIRECOES, EXTRAS, ITENS, ITENS_MOTO, type Ficha } from "@/lib/ficha";

/** Detalhes e opcionais, tudo opcional. Usado ao criar e ao editar o anúncio. */
export default function CamposDetalhes({ tipo, f = {} }: { tipo: string; f?: Ficha }) {
  const moto = tipo === "moto";
  const sel = (nome: keyof Ficha, rotulo: string, ops: (string | number)[]) => (
    <label className="rotulo">{rotulo}
      <select name={nome} defaultValue={String(f[nome] ?? "")} className="campo">
        <option value="">Não informar</option>
        {ops.map((o) => <option key={o} value={o}>{o}</option>)}
      </select>
    </label>
  );
  const marcar = (nome: "itens" | "extras", titulo: string, ops: string[]) => (
    <fieldset>
      <legend className="rotulo">{titulo}</legend>
      <div className="grid sm:grid-cols-2">
        {ops.map((i) => <label key={i} className="flex min-h-11 items-center gap-2 text-sm"><input type="checkbox" name={nome} value={i} defaultChecked={f[nome]?.includes(i)} className="size-5 shrink-0" />{i}</label>)}
      </div>
    </fieldset>
  );
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-2">
        {!moto && sel("carroceria", "Tipo de veículo", CARROCERIAS)}
        {sel("cor", "Cor", CORES)}
        {!moto && sel("portas", "Portas", [2, 3, 4, 5])}
        {!moto && sel("direcao", "Direção", DIRECOES)}
        {sel("final_placa", "Final da placa", [0, 1, 2, 3, 4, 5, 6, 7, 8, 9])}
        {!moto && sel("gnv", "Tem kit GNV?", ["Sim", "Não"])}
      </div>
      {marcar("itens", "Opcionais", moto ? ITENS_MOTO : ITENS)}
      {marcar("extras", "Situação do veículo", EXTRAS)}
    </div>
  );
}
