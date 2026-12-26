import Atualizar from "@/components/Atualizar";
import ListaVisitas, { type Visita } from "@/components/ListaVisitas";
import { exigirLogin } from "@/lib/sessao";

export const metadata = { title: "Minhas visitas", robots: { index: false } };

export default async function MinhasVisitas() {
  const { sb, user } = await exigirLogin();
  const { data } = await sb.from("visitas").select("*").eq("comprador_id", user.id).order("quando", { ascending: false }).limit(100);
  return (
    <div className="mx-auto max-w-2xl space-y-3">
      <Atualizar segundos={20} />
      <h1>Minhas visitas</h1>
      <ListaVisitas itens={(data ?? []) as Visita[]} daLoja={false} agora={new Date().getTime()} />
    </div>
  );
}
