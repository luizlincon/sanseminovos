-- Push notifications com consentimento: assinatura por usuário/dispositivo.
-- O envio só acontece para alerta que a pessoa pediu (busca salva, favorito
-- que baixou) e para notificação do lojista (lead, chat, lembrete do CRM).

create table public.push_assinaturas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.usuarios on delete cascade,
  endpoint text not null unique check (length(endpoint) <= 1024),
  p256dh text not null check (length(p256dh) <= 256),
  auth text not null check (length(auth) <= 128),
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index on public.push_assinaturas (user_id);

alter table public.push_assinaturas enable row level security;
revoke all on public.push_assinaturas from anon, authenticated;
grant select, insert, update, delete on public.push_assinaturas to authenticated;
grant all on public.push_assinaturas to service_role;
create policy minhas on public.push_assinaturas for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- marca de envio nas notificações do lojista (alertas já têm push_enviado_em)
alter table public.notificacoes add column push_enviado_em timestamptz;
create index on public.notificacoes (push_enviado_em) where push_enviado_em is null;
