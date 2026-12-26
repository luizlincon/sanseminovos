-- Push notifications com consentimento: assinatura por usuário/dispositivo.
-- O envio só acontece para alerta que a pessoa pediu (busca salva, favorito
-- que baixou) e para notificação do lojista (lead, chat, lembrete do CRM).

create table public.push_assinaturas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.usuarios on delete cascade,
  -- só serviço de push conhecido, https, sem porta nem usuário embutido:
  -- o servidor chama esse endereço no cron, então a regra mora no banco
  endpoint text not null unique check (endpoint ~ '^https://(fcm\.googleapis\.com|updates\.push\.services\.mozilla\.com|push\.services\.mozilla\.com|[a-z0-9-]+\.push\.apple\.com)/[^[:space:]]{1,900}$'),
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
-- histórico não vira push: só notificação nova, depois desta migration
update public.notificacoes set push_enviado_em = now();
create index on public.notificacoes (push_enviado_em) where push_enviado_em is null;

create or replace function private.limite_assinaturas_push() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform pg_advisory_xact_lock(hashtextextended('push:' || new.user_id, 0));
    if (select count(*) from public.push_assinaturas where user_id = new.user_id) >= 10 then
      raise exception 'Muitos aparelhos com aviso ligado. Desligue em um aparelho antigo.';
    end if;
  end if;
  return new;
end $$;
create trigger limite_assinaturas_push before insert on public.push_assinaturas
  for each row execute function private.limite_assinaturas_push();
