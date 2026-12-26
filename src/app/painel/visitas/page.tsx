import Atualizar from "@/components/Atualizar";
import ListaVisitas, { type Visita } from "@/components/ListaVisitas";
import { exigirVendedor } from "@/lib/sessao";

export const metadata = { title: "Visitas", robots: { index: false } };

export default async function VisitasDaLoja() {
  const { sb, vendedor } = await exigirVendedor();
  const { data } = await sb.from("visitas").select("*").eq("vendedor_id", vendedor.id).order("quando", { ascending: false }).limit(200);
  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <Atualizar segundos={20} />
      <h1>Visitas</h1>
      {vendedor.tipo !== "loja" && <p className="card">O agendamento de visitas é um recurso das lojas oficiais.</p>}
      <ListaVisitas itens={(data ?? []) as Visita[]} daLoja agora={new Date().getTime()} />
    </div>
  );
}
