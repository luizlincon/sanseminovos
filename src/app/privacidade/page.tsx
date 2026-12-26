import { MARCA } from "@/lib/marca";
export const metadata = { title: "Privacidade" };

export default function Privacidade() {
  const itens = [
    ["O que coletamos", "Nome, e-mail, telefone e, de quem vende, CPF ou CNPJ para verificação. Quem pede contato informa nome e WhatsApp."],
    ["Visitas aos anúncios", "Contamos visitas, cliques e tempo na página com um identificador aleatório guardado no navegador. O vendedor vê só os números: não sabe quem você é se você não entrar em contato."],
    ["Para que usamos", "Publicar anúncios, verificar vendedores, ligar comprador e vendedor e prevenir golpes."],
    ["Quem vê", "CPF nunca é público. Os dados de clientes de um vendedor só são vistos por ele."],
    ["Mensagens", "Só com consentimento registrado. Responda SAIR para não receber mais."],
    ["Seus direitos", "Peça ao vendedor ou à plataforma para exportar ou apagar seus dados."],
    ["Retenção", "Dados de clientes ficam até a exclusão pedida ou o encerramento da conta do vendedor. Registros de envio são mantidos sem o conteúdo."],
  ];
  return (
    <article className="card mx-auto max-w-2xl space-y-4">
      <h1>Privacidade</h1>
      <p className="text-suave">Rascunho do {MARCA}: precisa de revisão jurídica e do contato do responsável antes da publicação.</p>
      {itens.map(([t, d]) => <section key={t}><h2>{t}</h2><p>{d}</p></section>)}
    </article>
  );
}
