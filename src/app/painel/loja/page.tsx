import Link from "next/link";
import { salvarSaudacao } from "@/app/acoes/chat";
import { salvarEndereco, salvarImagemLoja, salvarPerfil } from "@/app/acoes/loja";
import Botao from "@/components/Botao";
import Compartilhar from "@/components/Compartilhar";
import { NOMES_CIDADES } from "@/lib/cidades";
import { fotoUrl } from "@/lib/formato";
import { SITE } from "@/lib/marca";
import { exigirVendedor } from "@/lib/sessao";

export default async function MinhaLoja() {
  const { sb, vendedor: v } = await exigirVendedor();
  const { data: loja } = await sb.from("lojas").select("endereco, horario").eq("vendedor_id", v.id).maybeSingle();
  const imagem = (qual: "logo" | "capa", titulo: string, path: string | null) => (
    <form action={salvarImagemLoja.bind(null, qual)} className="card space-y-3">
      <h2>{titulo}</h2>
      {path && <img src={fotoUrl(path)} alt="" className={qual === "logo" ? "size-24 rounded-full object-cover" : "aspect-[3/1] w-full rounded-2xl object-cover"} />}
      <label className="rotulo">Arquivo de imagem<input name="imagem" type="file" accept="image/*" required className="campo py-3" /></label>
      <Botao className="btn-2">Salvar {qual}</Botao>
    </form>
  );
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1>Minha loja digital</h1>
      <section className="card space-y-3">
        <p className="text-sm text-suave">Endereço da sua loja (toque para selecionar e copiar):</p><p className="rounded-2xl bg-fundo p-3 font-semibold break-all select-all">{SITE}/{v.slug}</p>
        {v.status === "aprovado" ? <div className="flex flex-wrap gap-2"><Link href={`/${v.slug}`} className="btn-1">Ver minha loja</Link><Compartilhar titulo={v.nome_publico} url={`/${v.slug}`} /></div>
          : <p className="text-sm text-suave">A página aparece depois da verificação.</p>}
        <form action={salvarEndereco} className="space-y-2">
          <label className="rotulo">Endereço da loja no site<input name="slug" defaultValue={v.slug} required minLength={3} maxLength={40} pattern="[a-z0-9]+(-[a-z0-9]+)*" className="campo" /></label>
          <p className="text-xs text-suave">Se mudar, o link antigo deixa de funcionar.</p>
          <Botao className="btn-2">Mudar endereço</Botao>
        </form>
      </section>
      {imagem("logo", "Logo", v.logo_path)}
      {imagem("capa", "Capa", v.capa_path)}
      <form action={salvarPerfil} className="card space-y-3">
        <h2>Informações</h2>
        <label className="rotulo">Cidade<select name="cidade" defaultValue={v.cidade} className="campo">{NOMES_CIDADES.map((c) => <option key={c}>{c}</option>)}</select></label>
        <label className="rotulo">Sobre<textarea name="descricao" defaultValue={v.descricao} maxLength={1000} rows={3} className="campo" /></label>
        {loja && <>
          <label className="rotulo">Endereço<input name="endereco" defaultValue={loja.endereco} required maxLength={200} className="campo" /></label>
          <label className="rotulo">Horário<input name="horario" defaultValue={loja.horario} maxLength={120} className="campo" /></label>
        </>}
        <p className="text-xs text-suave">Nome e WhatsApp passaram pela verificação; para mudar, fale com a plataforma.</p>
        <Botao>Salvar perfil</Botao>
      </form>
      <form action={salvarSaudacao} className="card space-y-3">
        <h2>Primeiro atendimento no chat</h2>
        <label className="rotulo">Resposta automática para a primeira mensagem (vazio desliga)<textarea name="saudacao" defaultValue={v.saudacao_chat} maxLength={500} rows={3} placeholder="Oi! Recebemos sua mensagem. Você pretende pagar à vista, financiar ou tem carro na troca?" className="campo" /></label>
        <Botao>Salvar saudação</Botao>
      </form>
    </div>
  );
}
