import { salvarAnuncio } from "@/app/acoes/vendedor";
import FormAnuncio from "@/components/FormAnuncio";
import { exigirVendedor } from "@/lib/sessao";

export default async function Novo() {
  const { vendedor } = await exigirVendedor();
  return <div className="mx-auto max-w-lg space-y-3"><h1>Novo anúncio</h1><FormAnuncio guiado a={{ cidade: vendedor.cidade }} acao={salvarAnuncio.bind(null, null)} /></div>;
}
