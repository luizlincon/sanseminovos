import NavPainel, { type Contadores } from "@/components/NavPainel";
import { selo } from "@/components/CardAnuncio";
import { exigirLogin } from "@/lib/sessao";

export const metadata = { robots: { index: false } };

export default async function Painel({ children }: { children: React.ReactNode }) {
  const { sb, user } = await exigirLogin();
  const { data: membro } = await sb.from("membros_vendedor").select("vendedor_id").eq("user_id", user.id).maybeSingle();
  if (!membro) return <div className="mx-auto max-w-2xl">{children}</div>;
  const { data: vendedor } = await sb.from("vendedores").select("id, nome_publico, tipo, status").eq("id", membro.vendedor_id).single();
  const agora = new Date().toISOString();
  const [{ count: notas }, { count: vencidas }, { data: conversas }, { count: visitas }] = await Promise.all([
    sb.from("notificacoes").select("id", { count: "exact", head: true }).eq("vendedor_id", membro.vendedor_id).is("lida_em", null),
    sb.from("tarefas_lembretes").select("id", { count: "exact", head: true }).eq("vendedor_id", membro.vendedor_id).eq("status", "aberta").lt("vence_em", agora),
    sb.from("conversas").select("ultima_em, lida_vendedor_em, ultima_de_vendedor").eq("vendedor_id", membro.vendedor_id).eq("ultima_de_vendedor", false).limit(200),
    sb.from("visitas").select("id", { count: "exact", head: true }).eq("vendedor_id", membro.vendedor_id).eq("status", "pendente").gt("quando", agora),
  ]);
  const chat = (conversas ?? []).filter((c) => !c.lida_vendedor_em || c.lida_vendedor_em < c.ultima_em).length;
  const contadores: Contadores = {
    hoje: (notas ?? 0) + (vencidas ?? 0),
    clientes: vencidas ?? 0,
    chat,
    visitas: visitas ?? 0,
  };
  return (
    <div className="grid items-start gap-5 lg:grid-cols-[240px_minmax(0,1fr)]">
      <NavPainel loja={vendedor?.nome_publico ?? "Minha loja"} seloLoja={vendedor ? selo(vendedor) : ""} contadores={contadores} />
      <div className="min-w-0 pb-4">{children}</div>
    </div>
  );
}
