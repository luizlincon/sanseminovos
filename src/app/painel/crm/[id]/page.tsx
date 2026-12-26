import Link from "next/link";
import { notFound } from "next/navigation";
import * as acao from "@/app/acoes/crm";
import { cancelarEnvio, enviarMensagem } from "@/app/acoes/whatsapp";
import { Assistente } from "@/components/Assistente";
import Botao from "@/components/Botao";
import { camposFaltando, chatPendente, combinam, sugerir, ultimoContato } from "@/lib/cerebro";
import FormCliente, { type Cliente } from "@/components/FormCliente";
import ListaTarefas from "@/components/ListaTarefas";
import { ETAPAS, INTERACOES, nomeEtapa, TIPOS_TAREFA } from "@/lib/crm";
import { dataHora, dinheiro, fone, paraLocal, waLink } from "@/lib/formato";
import { exigirVendedor } from "@/lib/sessao";

export default async function Ficha({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { sb, vendedor } = await exigirVendedor();
  const { data: c } = await sb.from("clientes_crm").select("*").eq("id", id).eq("vendedor_id", vendedor.id).maybeSingle();
  if (!c) notFound();
  await sb.rpc("registrar_acesso", { p_cliente: c.id, p_acao: "viu" });
  const [inter, hist, tarefas, tags, anuncios, envios, modelos] = await Promise.all([
    sb.from("interacoes").select("id, tipo, resumo, criado_em").eq("cliente_id", id).order("criado_em", { ascending: false }).limit(100),
    sb.from("historico_etapas").select("id, para, motivo, criado_em").eq("cliente_id", id).limit(100),
    sb.from("tarefas_lembretes").select("id, titulo, vence_em, cliente_id").eq("cliente_id", id).eq("status", "aberta").order("vence_em"),
    sb.from("cliente_etiquetas").select("etiqueta_id, etiquetas(nome)").eq("cliente_id", id),
    sb.from("cliente_anuncios").select("relacao, anuncios(id, marca, modelo, ano)").eq("cliente_id", id),
    sb.from("whatsapp_envios").select("id, texto, status, erro, agendado_para").eq("cliente_id", id).eq("destino", "cliente").order("criado_em", { ascending: false }).limit(10),
    sb.from("whatsapp_templates").select("id, nome").eq("vendedor_id", vendedor.id).eq("ativo", true).not("aprovado_em", "is", null),
  ]);
  const { data: conexao } = await sb.from("whatsapp_instancias").select("status").eq("vendedor_id", vendedor.id).maybeSingle();
  const agora = new Date().getTime();
  const [{ data: estoque }, { data: chats }, { data: visitasCliente }] = await Promise.all([
    sb.from("anuncios").select("id, marca, modelo, ano, preco, tipo").eq("vendedor_id", vendedor.id).eq("status", "ativo").limit(500),
    sb.from("conversas").select("id, ultima_de_vendedor, ultima_em, lida_vendedor_em").eq("cliente_id", id).order("ultima_em", { ascending: false }),
    sb.from("visitas").select("status, quando").eq("cliente_id", id),
  ]);
  const sugestao = sugerir(c, {
    agora,
    ultimoContato: ultimoContato(inter.data ?? [], chats ?? []),
    tarefas: tarefas.data ?? [],
    chatPendente: chatPendente(chats ?? []), interacoes: inter.data ?? [], visitas: visitasCliente ?? [],
  });
  const linha = [
    ...(inter.data ?? []).map((i) => ({ k: i.id as string, quando: i.criado_em, titulo: INTERACOES[i.tipo], texto: i.resumo })),
    ...(hist.data ?? []).map((h) => ({ k: `h${h.id}`, quando: h.criado_em, titulo: `Etapa: ${nomeEtapa(h.para)}`, texto: h.motivo ?? "" })),
  ].sort((a, b) => b.quando.localeCompare(a.quando));
  const podeEnviar = c.consentimento_em && !c.opt_out_em;
  const podeAgendar = !!c.consentimento_em && !c.opt_out_em && !!conexao;
  return (
    <div className="grid gap-4 lg:grid-cols-2">
      <div className="space-y-4">
        <Assistente s={sugestao} faltando={camposFaltando(c)} carros={combinam(c, estoque ?? [], ((anuncios.data ?? []) as unknown as { relacao: string; anuncios: { id: string } }[]).map((x) => ({ anuncio_id: x.anuncios.id, relacao: x.relacao })))} telefone={c.telefone} />
        {chats?.[0] && <Link href={`/mensagens/${chats[0].id}`} className="btn-2 w-full">Abrir conversa do chat</Link>}
        <section className="card space-y-3">
          <h1>{c.nome}</h1>
          <p className="text-suave">{fone(c.telefone)} · {c.interesse || "sem veículo definido"}{c.orcamento && ` · até ${dinheiro(c.orcamento)}`}{c.troca_modelo && ` · troca: ${c.troca_modelo} ${c.troca_ano ?? ""}`}</p>
          <div className="flex flex-wrap gap-1">
            {(tags.data ?? []).map((t) => (
              <form key={t.etiqueta_id} action={acao.removerEtiqueta.bind(null, c.id, t.etiqueta_id)}><button className="selo min-h-11 px-4" aria-label="Remover etiqueta">{(t.etiquetas as unknown as { nome: string }).nome} ✕</button></form>
            ))}
          </div>
          <form action={acao.adicionarEtiqueta.bind(null, c.id)} className="flex gap-2"><input name="nome" placeholder="Etiqueta" aria-label="Nova etiqueta" maxLength={30} className="campo mt-0" /><Botao className="btn-2">Adicionar</Botao></form>
          {c.opt_out_em
            ? <p className="rounded-2xl bg-amber-50 p-3 text-sm text-amber-900">Cliente pediu para não receber mensagens. Só fale se ele procurar a loja.</p>
            : <a href={waLink(c.telefone, `Olá, ${c.nome.split(" ")[0]}!`)} target="_blank" rel="noopener noreferrer" className="btn-1 w-full">Abrir WhatsApp</a>}
          <form action={acao.moverEtapaForm.bind(null, c.id)} className="space-y-2">
            <label className="rotulo">Etapa do funil<select name="etapa" defaultValue={c.etapa} key={c.etapa} className="campo">{ETAPAS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
            <input name="motivo" defaultValue={c.motivo_perda ?? ""} placeholder="Motivo (se perdido)" aria-label="Motivo da perda" className="campo" />
            <Botao className="btn-2">Mover</Botao>
          </form>
          {(anuncios.data ?? []).map((x) => {
            const a = x.anuncios as unknown as { id: string; marca: string; modelo: string; ano: number };
            return <p key={a.id + x.relacao} className="text-sm">{x.relacao === "origem" ? "Veio do anúncio" : "Perguntou sobre"}: <Link className="underline" href={`/painel/anuncios/${a.id}`}>{a.marca} {a.modelo} {a.ano}</Link></p>;
          })}
        </section>
        <section className="card space-y-3">
          <h2>Lembretes</h2>
          <ListaTarefas itens={tarefas.data ?? []} volta={`/painel/crm/${c.id}`} agora={agora} />
          <form action={acao.criarTarefa.bind(null, c.id)} className="space-y-2">
            <label className="rotulo">O que fazer<input name="titulo" required maxLength={160} placeholder={`Ligar para ${c.nome.split(" ")[0]}`} className="campo" /></label>
            <label className="rotulo">Quando<input name="quando" type="datetime-local" required defaultValue={paraLocal(new Date(agora + 86_400_000).toISOString())} className="campo" /></label>
            <div className="grid grid-cols-2 gap-2">
              <label className="rotulo">Tipo<select name="tipo" className="campo">{TIPOS_TAREFA.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select></label>
              <label className="rotulo">Repetir<select name="recorrencia" className="campo"><option value="">Não</option><option value="diaria">Todo dia</option><option value="semanal">Toda semana</option><option value="mensal">Todo mês</option></select></label>
            </div>
            {podeAgendar ? (
              <details className="rounded-2xl bg-fundo p-3">
                <summary className="text-sm font-medium">Enviar WhatsApp automático nesse dia</summary>
                <div className="space-y-2 pt-2">
                  <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" name="enviar" className="size-5 shrink-0" />Aprovo o envio desta mensagem na data e hora acima</label>
                  <label className="rotulo">Mensagem agendada<textarea name="mensagem" maxLength={1000} rows={3} defaultValue={`Oi ${c.nome.split(" ")[0]}, tudo bem? Passando para falar com você, como combinamos.`} className="campo" /></label>
                  <p className="text-sm text-suave">Sai no horário de envio permitido (segunda a sábado). Se você concluir o lembrete antes, a mensagem é cancelada.</p>
                </div>
              </details>
            ) : <p className="text-sm text-suave">Para agendar também a mensagem automática: registre a autorização do cliente e conecte seu WhatsApp.</p>}
            <Botao>Criar lembrete</Botao>
          </form>
        </section>
        <section className="card space-y-3">
          <h2>Mensagem pelo sistema</h2>
          {c.opt_out_em ? <p className="text-marca-escura">Este cliente pediu para não receber mensagens. O envio está bloqueado.</p>
            : !c.consentimento_em ? <form action={acao.registrarConsentimento.bind(null, c.id)} className="space-y-2"><p className="text-sm text-suave">Sem consentimento registrado, o sistema não envia.</p><Botao className="btn-2">O cliente autorizou contato pelo WhatsApp</Botao></form>
            : !conexao ? <p className="text-sm text-suave">Para enviar pelo sistema, <Link href="/painel/whatsapp" className="underline">conecte seu WhatsApp</Link>. Enquanto isso, use o botão “Abrir WhatsApp”.</p>
            : (
              <form action={enviarMensagem.bind(null, c.id)} className="space-y-2">
                <label className="rotulo">Modelo aprovado<select name="modelo" className="campo"><option value="">Escrever agora</option>{modelos.data?.map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}</select></label>
                <label className="rotulo">Mensagem (se não usar modelo)<textarea name="texto" maxLength={1000} rows={3} className="campo" /></label>
                <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" required className="size-5" />Revisei e aprovo este envio</label>
                <Botao>Colocar na fila</Botao>
              </form>
            )}
          {podeEnviar && <form action={acao.marcarOptOut.bind(null, c.id)}><Botao className="btn-2">Cliente pediu para parar</Botao></form>}
          {envios.data?.map((e) => (
            <div key={e.id} className="rounded-2xl bg-fundo p-3 text-sm">
              <p>{e.texto}</p>
              <p className="text-suave">{e.status.replace("_", " ")} · {dataHora(e.agendado_para)}{e.erro && ` · ${e.erro}`}</p>
              {e.status === "na_fila" && <form action={cancelarEnvio.bind(null, e.id, `/painel/crm/${c.id}`)}><button className="chip">Cancelar</button></form>}
            </div>
          ))}
        </section>
      </div>
      <div className="space-y-4">
        <section className="card space-y-3">
          <h2>Registrar o que aconteceu</h2>
          <form action={acao.registrarInteracao.bind(null, c.id)} className="space-y-2">
            <input name="resumo" placeholder="Resumo (opcional)" aria-label="Resumo" maxLength={2000} className="campo" />
            <div className="flex flex-wrap gap-2">
              {[["ligacao", "Liguei"], ["whatsapp_enviado", "Mandei mensagem"], ["visita", "Visitou"], ["proposta", "Fez proposta"], ["anotacao", "Anotar"]].map(([v, t]) => <Botao key={v} name="tipo" value={v} className="chip">{t}</Botao>)}
            </div>
          </form>
          <h2>Linha do tempo</h2>
          <ol className="space-y-3 border-l-2 border-linha pl-4">
            {linha.map((l) => <li key={l.k}><p className="text-sm font-medium">{l.titulo}</p>{l.texto && <p className="whitespace-pre-line break-words">{l.texto}</p>}<p className="text-xs text-suave">{dataHora(l.quando)}</p></li>)}
          </ol>
        </section>
        <details><summary className="min-h-11 cursor-pointer font-medium">Editar dados</summary><FormCliente c={c as Cliente} acao={acao.salvarCliente.bind(null, c.id)} /></details>
        <details className="card">
          <summary className="min-h-11 cursor-pointer text-sm">Pedido do titular (LGPD)</summary>
          <p className="mt-3"><a className="btn-2" href={`/api/clientes/${c.id}`} download>Exportar dados</a></p>
          <form action={acao.apagarCliente.bind(null, c.id)} className="mt-3 space-y-2">
            <label className="rotulo">Para apagar de vez, digite APAGAR<input name="confirmo" className="campo" /></label>
            <Botao className="btn-2">Apagar cliente</Botao>
          </form>
        </details>
      </div>
    </div>
  );
}
