"use client";
import { useState } from "react";
import Botao from "./Botao";
import CampoDescricao from "./CampoDescricao";
import CamposDetalhes from "./CamposDetalhes";
import Mascara from "./Mascara";
import { catalogo } from "@/lib/catalogo";
import { NOMES_CIDADES } from "@/lib/cidades";

export type Anuncio = Partial<Record<"tipo" | "marca" | "modelo" | "versao" | "cidade" | "cambio" | "combustivel" | "descricao", string>> & { ano?: number; km?: number; preco?: number };
/** Poucos campos por tela. Os passos ficam no mesmo formulário, nada se perde ao voltar. */
export default function FormAnuncio({ acao, a = {}, guiado }: { acao: (f: FormData) => void; a?: Anuncio; guiado?: boolean }) {
  const [passo, setPasso] = useState(0);
  const [local, setLocal] = useState<{ lat: string; lng: string } | null>(null);
  const [aviso, setAviso] = useState("");
  const [escolha, setEscolha] = useState({ tipo: a.tipo ?? "carro", marca: a.marca ?? "", modelo: a.modelo ?? "" });
  const marcas = catalogo(escolha.tipo);
  const modelos = marcas[escolha.marca] ?? {};
  const versoes = modelos[escolha.modelo] ?? [];
  const lembrar = (chave: "tipo" | "marca" | "modelo") => ({ onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => setEscolha({ ...escolha, [chave]: e.target.value }) });
  function localizar() {
    setAviso("Buscando…");
    navigator.geolocation.getCurrentPosition(
      (p) => { setLocal({ lat: p.coords.latitude.toFixed(2), lng: p.coords.longitude.toFixed(2) }); setAviso("Localização aproximada (~1 km) salva com o anúncio."); },
      () => setAviso("Sem permissão de localização: vamos usar o centro da cidade."),
    );
  }
  const ver = (n: number) => (!guiado || passo === n ? "space-y-3" : "hidden");
  function avancar(e: React.MouseEvent<HTMLButtonElement>) {
    const campos = e.currentTarget.form!.querySelectorAll<HTMLInputElement>(`[data-passo="${passo}"] input`);
    if ([...campos].every((c) => c.reportValidity())) setPasso(passo + 1);
  }
  const campo = (nome: keyof Anuncio, rotulo: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="rotulo">{rotulo}<input name={nome} defaultValue={a[nome]} className="campo" {...extra} /></label>
  );
  const sel = (nome: keyof Anuncio, rotulo: string, ops: string[][]) => (
    <label className="rotulo">{rotulo}<select name={nome} defaultValue={a[nome]} className="campo">{ops.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
  );
  return (
    <form action={acao} className="card space-y-4" onKeyDown={(e) => { if (guiado && passo < 2 && e.key === "Enter") e.preventDefault(); }}>
      {guiado && <p className="text-sm text-suave">Passo {passo + 1} de 3 · depois vêm as fotos</p>}
      <div data-passo="0" className={ver(0)}>
        <label className="rotulo">Tipo<select name="tipo" defaultValue={escolha.tipo} className="campo" {...lembrar("tipo")}><option value="carro">Carro</option><option value="moto">Moto</option></select></label>
        {campo("marca", "Marca", { required: true, list: "marcas", autoComplete: "off", ...lembrar("marca") })}
        <datalist id="marcas">{Object.keys(marcas).map((m) => <option key={m} value={m} />)}</datalist>
        {campo("modelo", "Modelo", { required: true, list: "modelos", autoComplete: "off", ...lembrar("modelo") })}
        <datalist id="modelos">{Object.keys(modelos).map((m) => <option key={m} value={m} />)}</datalist>
        {campo("versao", "Versão (opcional)", { list: "versoes", autoComplete: "off" })}
        <datalist id="versoes">{versoes.map((m) => <option key={m} value={m} />)}</datalist>
        <label className="rotulo">Ano<Mascara tipo="ano" name="ano" required pattern="(19|20)\d\d" defaultValue={a.ano} /></label>
      </div>
      <div data-passo="1" className={ver(1)}>
        <label className="rotulo">Quilometragem<Mascara tipo="milhar" name="km" required defaultValue={a.km} /></label>
        <label className="rotulo">Preço (R$)<Mascara tipo="dinheiro" name="preco" required defaultValue={a.preco} /></label>
        {sel("cidade", "Cidade", NOMES_CIDADES.map((c) => [c, c]))}
        <button type="button" className="btn-2 w-full" onClick={localizar}>Usar a localização atual do veículo</button>
        {aviso && <p role="status" className="text-sm text-suave">{aviso}</p>}
        <input type="hidden" name="lat" value={local?.lat ?? ""} />
        <input type="hidden" name="lng" value={local?.lng ?? ""} />
      </div>
      <div data-passo="2" className={ver(2)}>
        {sel("cambio", "Câmbio", [["", "Não informar"], ["manual", "Manual"], ["automatico", "Automático"]])}
        {sel("combustivel", "Combustível", [["", "Não informar"], ["flex", "Flex"], ["gasolina", "Gasolina"], ["etanol", "Etanol"], ["diesel", "Diesel"], ["eletrico", "Elétrico"], ["hibrido", "Híbrido"], ["gnv", "GNV"]])}
        {guiado && (
          <details className="rounded-2xl border border-linha p-3">
            <summary className="min-h-11 cursor-pointer content-center font-medium">Detalhes e opcionais (ajuda a vender)</summary>
            <div className="pt-3"><CamposDetalhes key={escolha.tipo} tipo={escolha.tipo} /></div>
          </details>
        )}
        {guiado ? <CampoDescricao inicial={a.descricao} /> : <input type="hidden" name="descricao" value={a.descricao ?? ""} />}
      </div>
      <div className="flex gap-2">
        {guiado && passo > 0 && <button type="button" className="btn-2" onClick={() => setPasso(passo - 1)}>Voltar</button>}
        {guiado && passo < 2
          ? <button key="avancar" type="button" className="btn-1 flex-1" onClick={avancar}>Continuar</button>
          : <Botao key="salvar" className="btn-1 flex-1">{guiado ? "Salvar e enviar fotos" : "Salvar"}</Botao>}
      </div>
    </form>
  );
}
