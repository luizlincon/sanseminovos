# San Seminovos

Marketplace de carros e motos seminovos com CRM para o lojista e WhatsApp via Evolution API.

## Rodar no computador

Precisa de Node 22+ e Docker.

```bash
npm install
npx supabase start -x realtime,studio,edge-runtime,logflare,vector,supavisor,imgproxy,postgres-meta
cp .env.example .env.local   # preencha com as chaves de `npx supabase status -o env`
npm run seed                 # dados fictícios de demonstração
npm run dev -- -p 3100
npm run worker               # lembretes e fila de envio (outro terminal)
```

Portas locais: banco 55321/55322, e-mail de teste 55324, Evolution 8089.

## Testes

| Comando | O que cobre |
|---|---|
| `npm test` | permissões, isolamento entre lojas, limite, opt-out, webhook, fila, lembretes |
| `npm run typecheck` | tipos |
| `node tests/e2e.mjs` | fluxo de lojista, comprador e admin em tela de celular (usa o Edge ou `CANAL=chrome`) |
| `node tests/mobile.mjs` | todas as telas em 320, 360 e 390 px |
| `node --env-file=.env.local tests/evolution.mjs` | Evolution local real e ataques ao webhook |

Os testes só aceitam endereços locais. Recrie o banco (`npx supabase db reset && npm run seed`) antes dos testes de tela.

## Administrador

Crie a conta pelo site e rode `npm run admin -- email@dominio`.

## Onde mudar

- Nome da marca: `src/lib/marca.ts`
- Limite grátis, mínimo de fotos, alerta de preço: tabela `configuracoes`
- Regras de negócio e permissões: `supabase/migrations/`

Veja `docs/ARQUITETURA.md` e `docs/DEPLOY.md`.

## Recursos e testes de tela

Chat com o comprador (respostas rápidas dos dois lados), assistente do vendedor (regras, sem IA paga), loja digital em /loja/<endereço>, busca por raio, Para você, comparador, consulta FIPE (serviço gratuito não oficial; FIPE_API_URL troca o endereço), busca salva com alerta, histórico de preço do anúncio e app instalável pelo site (PWA iOS/Android) com push por consentimento — chaves VAPID no `.env.example`, sem elas o push fica desligado e o resto funciona.

Com o site rodando e logo após `npx supabase db reset && npm run seed`: `node tests/botoes.mjs`, `node tests/e2e.mjs`, `node tests/mobile.mjs`.
