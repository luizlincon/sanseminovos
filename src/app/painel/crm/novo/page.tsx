import { salvarCliente } from "@/app/acoes/crm";
import FormCliente from "@/components/FormCliente";
import { exigirVendedor } from "@/lib/sessao";

export default async function NovoCliente() {
  await exigirVendedor();
  return <div className="mx-auto max-w-lg space-y-3"><h1>Novo cliente</h1><FormCliente acao={salvarCliente.bind(null, null)} /></div>;
}
