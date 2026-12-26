import Simulador from "@/components/Simulador";
import { data } from "@/lib/formato";
import { numeroBR } from "@/lib/numero";
import { taxasVeiculos } from "@/lib/taxas";

export const metadata = { title: "Financiamento e refinanciamento de veículos", description: "Taxas de juros por banco publicadas pelo Banco Central e simulação de parcelas." };

const pct = (n: number) => `${n.toFixed(2).replace(".", ",")}%`;
const dia = (d: string) => data(`${d}T12:00:00Z`);

export default async function Financiamento({ searchParams }: { searchParams: Promise<{ valor?: string }> }) {
  const valor = numeroBR((await searchParams).valor ?? "") ?? undefined;
  const t = await taxasVeiculos();
  const linha = (b: { banco: string; mes: number; ano: number }) => (
    <li key={b.banco} className="flex items-center justify-between gap-3 border-b border-linha py-2 text-sm last:border-0">
      <span className="min-w-0 break-words">{b.banco}</span>
      <span className="shrink-0 text-right"><strong>{pct(b.mes)}</strong> ao mês<br /><span className="text-suave">{pct(b.ano)} ao ano</span></span>
    </li>
  );
  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h1>Financiamento</h1>
      <Simulador valorInicial={valor} taxa={t?.mediana} bancos={t?.bancos ?? []} />
      <section className="card space-y-2">
        <h2>Juros de veículos hoje</h2>
        {!t ? <p>Não foi possível consultar o Banco Central agora. Você ainda pode simular informando a taxa.</p> : (
          <>
            <p className="text-sm text-suave">Taxas médias que cada instituição praticou de {dia(t.inicio)} a {dia(t.fim)}, segundo o <a className="underline" href="https://www.bcb.gov.br/estatisticas/txjuros" target="_blank" rel="noopener noreferrer">Banco Central</a>. A sua depende de análise de crédito, entrada, prazo e ano do veículo. Bancos de montadora podem ter condições só para zero km.</p>
            <ul>{t.bancos.slice(0, 10).map(linha)}</ul>
            {t.bancos.length > 10 && <details><summary className="text-sm font-medium">Ver todos os {t.bancos.length} bancos</summary><ul>{t.bancos.slice(10).map(linha)}</ul></details>}
          </>
        )}
      </section>
    </div>
  );
}
