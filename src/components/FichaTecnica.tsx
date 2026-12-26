import { salvarFicha } from "@/app/acoes/ficha";
import Botao from "./Botao";
import BuscarFipe from "./BuscarFipe";
import CamposDetalhes from "./CamposDetalhes";
import { lerFicha } from "@/lib/ficha";
import { dinheiro } from "@/lib/formato";

type A = { id: string; tipo: string; ficha: unknown; fipe_valor: number | null; fipe_modelo: string | null; fipe_mes: string | null };

export default function FichaTecnica({ a }: { a: A }) {
  const f = lerFicha(a.ficha);
  const campo = (nome: keyof typeof f, rotulo: string, modo: "decimal" | "text" = "decimal") => (
    <label className="rotulo">{rotulo}<input name={nome} inputMode={modo} maxLength={40} defaultValue={String(f[nome] ?? "")} className="campo" /></label>
  );
  return (
    <>
      <section className="card space-y-3">
        <h2>Tabela FIPE</h2>
        {a.fipe_valor ? <p><strong>{dinheiro(a.fipe_valor)}</strong> <span className="text-sm text-suave">{a.fipe_modelo} · {a.fipe_mes}</span></p> : <p className="text-sm text-suave">Ajuda o comprador a comparar. O valor vem da consulta, não dá para digitar.</p>}
        <BuscarFipe anuncio={a.id} />
      </section>
      <form action={salvarFicha.bind(null, a.id)} className="card space-y-3">
        <h2>Detalhes e ficha técnica <span className="text-sm font-normal text-suave">(opcional)</span></h2>
        <div className="grid grid-cols-2 gap-2">
          {campo("motor", "Motor", "text")}
          {campo("potencia_cv", "Potência (cv)")}
          {campo("consumo_cidade", "Km/l cidade")}
          {campo("consumo_estrada", "Km/l estrada")}
          {a.tipo === "moto" ? campo("cilindrada", "Cilindrada (cc)") : campo("porta_malas_l", "Porta-malas (L)")}
        </div>
        <CamposDetalhes tipo={a.tipo} f={f} />
        <Botao>Salvar ficha</Botao>
      </form>
    </>
  );
}
