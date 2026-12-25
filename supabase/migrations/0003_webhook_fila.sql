-- Fila do webhook: guarda o evento antes de processar; reentrega não duplica.
create table public.webhook_fila (
  id bigint generated always as identity primary key,
  instancia text not null,
  mensagem_id text not null,
  dados jsonb not null,
  tentativas int not null default 0,
  erro text,
  processado_em timestamptz,
  criado_em timestamptz not null default now(),
  unique (instancia, mensagem_id)
);
alter table public.webhook_fila enable row level security;
revoke all on public.webhook_fila from anon, authenticated;
grant all on public.webhook_fila to service_role;
