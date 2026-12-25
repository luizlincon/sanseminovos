import Link from "next/link";
import Kanban from "@/components/Kanban";
import { ETAPAS } from "@/lib/crm";
import { digitos } from "@/lib/documentos";
import { exigirVendedor } from "@/lib/sessao";

type Linha = { id: string; nome: string; telefone: string; interesse: string; etapa: string; cliente_etiquetas: { etiquetas: { nome: string } | null }[]; tarefas_lembretes: { status: string; vence_em: string }[] };

export default async function Clientes({ searchParams }: { searchParams: Promise<{ q?: string; etapa?: string; vencidas?: string }> }) {
  const f = await searchParams;
  const { sb, vendedor } = await exigirVendedor();
  const { data } = await sb.from("clientes_crm")
    .select("id, nome, telefone, interesse, etapa, cliente_etiquetas(etiquetas(nome)), tarefas_lembretes(status, vence_em)")
    .eq("vendedor_id", vendedor.id).order("criado_em", { ascending: false }).limit(1000);
  const agora = new Date().getTime();
  const norm = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const q = norm(f.q ?? "").trim();
  const numero = /^[\d\s()+-]+$/.test(q) ? digitos(q) : "";
  const clientes = ((data ?? []) as unknown as Linha[]).map((c) => ({
    ...c,
    etiquetas: c.cliente_etiquetas.map((e) => e.etiquetas?.nome ?? "").filter(Boolean),
    vencida: c.tarefas_lembretes.some((t) => t.status === "aberta" && new Date(t.vence_em).getTime() < agora),
  })).filter((c) =>
    (!q || (numero ? c.telefone.includes(numero) : norm([c.nome, c.interesse, ...c.etiquetas].join(" ")).includes(q))) &&
    (!f.etapa || c.etapa === f.etapa) && (!f.vencidas || c.vencida));
  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-2"><h1>Clientes</h1><Link href="/painel/crm/novo" className="btn-1">Novo cliente</Link></div>
      <form className="flex flex-wrap items-center gap-2">
        <input name="q" defaultValue={f.q} placeholder="Nome, telefone, veículo ou etiqueta" aria-label="Buscar cliente" className="campo mt-0 max-w-xs rounded-full" />
        <select name="etapa" defaultValue={f.etapa ?? ""} aria-label="Etapa" className="campo mt-0 w-auto rounded-full"><option value="">Todas as etapas</option>{ETAPAS.map(([v, t]) => <option key={v} value={v}>{t}</option>)}</select>
        <label className="chip gap-2"><input type="checkbox" name="vencidas" value="1" defaultChecked={!!f.vencidas} />Atrasadas</label>
        <button className="btn-2">Filtrar</button>
        {(f.q || f.etapa || f.vencidas) && <Link href="/painel/crm" className="chip">Limpar</Link>}
      </form>
      <p className="text-sm text-suave">{clientes.length} {clientes.length === 1 ? "cliente" : "clientes"}</p>
      <Kanban clientes={clientes} filtrado={!!(f.q || f.etapa || f.vencidas)} />
    </div>
  );
}
