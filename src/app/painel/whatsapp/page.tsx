import * as acao from "@/app/acoes/whatsapp";
import Botao from "@/components/Botao";
import Parear from "@/components/Parear";
import { SUGESTOES } from "@/lib/textos";
import { dataHora } from "@/lib/formato";
import { exigirVendedor } from "@/lib/sessao";
import Mascara from "@/components/Mascara";

const GATILHOS = [
  ["primeira_resposta", "Resposta automática a quem chamar (qualquer hora, 1 por dia)", ""],
  ["sem_resposta", "Sem resposta na etapa Conversando", "Dias sem resposta"],
  ["financiamento_retorno", "Parado em Financiamento", "Dias parado"],
  ["testdrive_vespera", "Véspera de visita ou test drive", ""],
];

export default async function WhatsApp() {
  const { sb, vendedor } = await exigirVendedor();
  const [{ data: i }, { data: modelos }, { data: regras }, { data: envios }] = await Promise.all([
    sb.from("whatsapp_instancias").select("*").eq("vendedor_id", vendedor.id).maybeSingle(),
    sb.from("whatsapp_templates").select("*").eq("vendedor_id", vendedor.id).order("nome"),
    sb.from("whatsapp_regras").select("*").eq("vendedor_id", vendedor.id),
    sb.from("whatsapp_envios").select("id, destino, texto, status, erro, agendado_para, regra_id, clientes_crm(nome)").eq("vendedor_id", vendedor.id).order("criado_em", { ascending: false }).limit(50),
  ]);
  const num = (nome: string, rotulo: string, min: number, max: number) => (
    <label className="rotulo">{rotulo}<input name={nome} type="number" min={min} max={max} defaultValue={i?.[nome]} required className="campo" /></label>
  );
  const formModelo = (m?: { id: string; nome: string; texto: string; aprovado_em: string | null }) => (
    <form key={m?.id ?? "novo"} action={acao.salvarModelo.bind(null, m?.id ?? null)} className="space-y-2 rounded-2xl bg-fundo p-3">
      <label className="rotulo">Nome<input name="nome" required maxLength={60} defaultValue={m?.nome} className="campo" /></label>
      <label className="rotulo">Texto. Use {"{nome}"}, {"{veiculo}"} e {"{loja}"}<textarea name="texto" required maxLength={1000} rows={3} defaultValue={m?.texto} className="campo" /></label>
      <label className="flex min-h-11 items-center gap-3 text-sm"><input type="checkbox" name="aprovo" defaultChecked={!!m?.aprovado_em} className="size-5" />Aprovo este texto para envio</label>
      <Botao className="btn-2">{m ? "Salvar" : "Criar modelo"}</Botao>
    </form>
  );
  return (
    <div className="space-y-4">
      <h1>WhatsApp</h1>
      <p className="rounded-2xl bg-amber-50 p-4 text-sm text-amber-900">O WhatsApp pode restringir números que abusam de mensagens ou usam conexões não oficiais. Os limites abaixo reduzem o risco, mas não garantem imunidade. Só envie para quem autorizou.</p>
      <section className={`card space-y-3 border-2 ${i?.status === "conectado" ? "border-sinal" : "border-marca"}`}>
        <h2>{i?.status === "conectado" ? "WhatsApp conectado" : i?.status === "pareando" ? "Aguardando leitura do QR" : "WhatsApp desconectado"}</h2>
        <p className="text-sm text-suave">{i?.status === "conectado"
          ? "Lembretes e regras aprovadas saem por este número, dentro dos limites abaixo."
          : "Sem conectar, nenhum lembrete automático sai. Aponte a câmera do celular da loja para o QR grande abaixo."}</p>
        {i?.ultimo_erro && <p className="text-sm text-marca-escura">Último erro: {i.ultimo_erro}</p>}
        {i?.pausado_em && <form action={acao.retomar} className="space-y-2"><p className="text-marca-escura">Envios pausados após erros seguidos.</p><Botao>Retomar envios</Botao></form>}
        {i?.status === "conectado" ? <form action={acao.desconectar}><Botao className="btn-2">Desconectar</Botao></form> : <Parear />}
      </section>
      {i && (
        <form action={acao.salvarLimites} className="card grid grid-cols-2 gap-3 md:grid-cols-3">
          <h2 className="col-span-full">Limites e horário (segunda a sábado)</h2>
          {num("limite_hora", "Máximo por hora", 1, 30)}{num("limite_dia", "Máximo por dia", 1, 150)}{num("intervalo_seg", "Segundos entre mensagens", 30, 3600)}
          {num("hora_inicio", "Começa às", 7, 20)}{num("hora_fim", "Termina às", 8, 21)}
          <label className="rotulo">Seu WhatsApp para lembretes<Mascara tipo="telefone" name="numero_lembrete" defaultValue={i.numero_lembrete ?? ""} /></label>
          <div className="col-span-full"><Botao>Salvar</Botao></div>
        </form>
      )}
      {!regras?.some((r) => r.gatilho === "primeira_resposta") && (
        <section className="card space-y-3" aria-label="Atendimento automático">
          <h2>Atendimento automático</h2>
          <p className="text-sm">Com um clique, o sistema responde quem chamar, anota se é à vista, financiado ou troca, e retorna em 2 dias para quem autorizou e não respondeu. Se você já estiver conversando, ele não se mete. Leia os textos; ao ligar, você os aprova:</p>
          {Object.values(SUGESTOES).map((m) => <blockquote key={m.nome} className="rounded-2xl bg-fundo p-3 text-sm"><strong>{m.nome}:</strong> {m.texto}</blockquote>)}
          <form action={acao.ligarAtendimento}><Botao className="btn-1 w-full">Aprovar textos e ligar</Botao></form>
          {i?.status !== "conectado" && <p className="text-sm text-suave">Só funciona depois de conectar o seu WhatsApp acima.</p>}
        </section>
      )}
      <section className="card space-y-3"><h2>Modelos de mensagem</h2>{modelos?.map(formModelo)}<details><summary className="min-h-11 cursor-pointer font-medium">Novo modelo</summary>{formModelo()}</details></section>
      <section className="card space-y-3">
        <h2>Regras automáticas (só valem com a sua aprovação)</h2>
        <p className="text-sm text-suave">A resposta automática vai só para quem mandou mensagem primeiro. As demais, só para clientes com consentimento. Telefone digitado no site só entra depois que o próprio número mandar mensagem.</p>
        {GATILHOS.map(([g, titulo, dias]) => {
          const r = regras?.find((x) => x.gatilho === g);
          return (
            <form key={g} action={acao.salvarRegra.bind(null, g)} className="space-y-2 rounded-2xl bg-fundo p-3">
              <p className="font-medium">{titulo} {r && <span className="selo">ligada</span>}</p>
              <label className="rotulo">Modelo aprovado<select name="modelo" defaultValue={r?.template_id ?? ""} className="campo"><option value="">Desligada</option>{modelos?.filter((m) => m.aprovado_em).map((m) => <option key={m.id} value={m.id}>{m.nome}</option>)}</select></label>
              {dias && <label className="rotulo">{dias}<input name="dias" type="number" min={1} max={30} defaultValue={r?.dias ?? 2} className="campo" /></label>}
              <Botao className="btn-2">Salvar regra</Botao>
            </form>
          );
        })}
      </section>
      <section className="card space-y-2">
        <h2>Histórico de envios</h2>
        {!envios?.length && <p className="text-suave">Nenhum envio ainda.</p>}
        {envios?.map((e) => (
          <div key={e.id} className="rounded-2xl bg-fundo p-3 text-sm">
            <p className="font-medium">{e.destino === "lojista" ? "Lembrete para você" : (e.clientes_crm as unknown as { nome: string } | null)?.nome ?? "Cliente apagado"} · {e.status.replace("_", " ")}{e.destino === "cliente" && (e.regra_id ? " · regra" : " · aprovação manual")}</p>
            <p>{e.texto}</p>
            <p className="text-suave">{dataHora(e.agendado_para)}{e.erro && ` · ${e.erro}`}</p>
            {e.status === "na_fila" && <form action={acao.cancelarEnvio.bind(null, e.id, "/painel/whatsapp")}><button className="chip">Cancelar</button></form>}
          </div>
        ))}
      </section>
    </div>
  );
}
