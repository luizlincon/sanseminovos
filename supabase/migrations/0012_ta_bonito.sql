-- "Tá bonito" 👌🏼 (26/12/2026): o like do San. Quanto mais tá bonito, mais
-- destaque orgânico no ranking (teto e decaimento em src/lib/relevancia.ts).
-- Anti-gaming: exige conta (mesma rota do favorito), um por pessoa por anúncio,
-- dono/membro da loja não curte o próprio anúncio, limite de ritmo por conta,
-- conta recém-criada pesa menos no ranking e o contador é derivado da tabela.

create table public.ta_bonito (
  user_id uuid not null default auth.uid() references public.usuarios on delete cascade,
  anuncio_id uuid not null references public.anuncios on delete cascade,
  criado_em timestamptz not null default now(),
  primary key (user_id, anuncio_id)
);
create index on public.ta_bonito (anuncio_id, criado_em desc);

alter table public.anuncios add column ta_bonito int not null default 0 check (ta_bonito >= 0);

-- contador sempre derivado da fonte real (insert/delete na tabela)
create or replace function private.contar_ta_bonito() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    update public.anuncios set ta_bonito = ta_bonito + 1 where id = new.anuncio_id;
    return new;
  end if;
  update public.anuncios set ta_bonito = greatest(0, ta_bonito - 1) where id = old.anuncio_id;
  return old;
end $$;
create trigger contar_ta_bonito after insert or delete on public.ta_bonito
  for each row execute function private.contar_ta_bonito();

alter table public.ta_bonito enable row level security;
-- leitura só das próprias linhas (para marcar o botão); escrita só pela RPC abaixo
grant select on public.ta_bonito to authenticated;
create policy meus on public.ta_bonito for select using (user_id = auth.uid());

create or replace function public.alternar_ta_bonito(p_anuncio uuid)
returns table (ativo boolean, total int)
language plpgsql security definer set search_path = '' as $$
declare a public.anuncios; ja boolean;
begin
  if auth.uid() is null then raise exception 'Entre para dizer tá bonito'; end if;
  perform private.limitar('tabonito:' || auth.uid(), 60, 3600);
  perform private.limitar('tabonito-burst:' || auth.uid(), 20, 60);
  select * into a from public.anuncios where id = p_anuncio for update;
  if a.id is null or not private.anuncio_publico(a) then raise exception 'Anúncio indisponível'; end if;
  if exists (select 1 from public.membros_vendedor m
             where m.vendedor_id = a.vendedor_id and m.user_id = auth.uid()) then
    raise exception 'Você não pode dizer tá bonito no seu próprio anúncio';
  end if;
  select exists (select 1 from public.ta_bonito t
                 where t.user_id = auth.uid() and t.anuncio_id = p_anuncio) into ja;
  if ja then
    delete from public.ta_bonito where user_id = auth.uid() and anuncio_id = p_anuncio;
  else
    insert into public.ta_bonito (user_id, anuncio_id) values (auth.uid(), p_anuncio)
    on conflict do nothing;
  end if;
  select x.ta_bonito into total from public.anuncios x where x.id = p_anuncio;
  ativo := not ja;
  return next;
end $$;
revoke all on function public.alternar_ta_bonito(uuid) from public, anon;
grant execute on function public.alternar_ta_bonito(uuid) to authenticated;

-- Peso para o ranking: decaimento com meia-vida de 30 dias (like antigo não
-- sustenta anúncio velho) e conta com menos de 24h pesando 0,3 (massa de
-- conta nova não infla destaque). Só anúncio público entra.
create or replace function public.ta_bonito_pesos(p_ids uuid[])
returns table (anuncio_id uuid, peso numeric)
language sql stable security definer set search_path = '' as $$
  select t.anuncio_id,
         sum((case when u.criado_em > now() - interval '24 hours' then 0.3 else 1 end)
             * power(0.5, extract(epoch from (now() - t.criado_em)) / 86400 / 30))::numeric
  from public.ta_bonito t
  join public.usuarios u on u.id = t.user_id
  join public.anuncios a on a.id = t.anuncio_id
  where t.anuncio_id = any (p_ids[1:500]) and private.anuncio_publico(a)
  group by t.anuncio_id
$$;
revoke all on function public.ta_bonito_pesos(uuid[]) from public;
grant execute on function public.ta_bonito_pesos(uuid[]) to anon, authenticated;
