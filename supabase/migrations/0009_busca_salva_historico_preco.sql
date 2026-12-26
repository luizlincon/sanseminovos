-- Busca salva com alerta + histórico de preço do anúncio (escopo aprovado 25/12/2026).
-- Sem dinheiro envolvido: alerta é aviso para quem pediu, com opt-out por busca.

create table public.historico_precos (
  id bigint generated always as identity primary key,
  anuncio_id uuid not null references public.anuncios on delete cascade,
  preco_anterior numeric(12,2),
  preco_novo numeric(12,2) not null check (preco_novo > 0),
  criado_em timestamptz not null default now()
);
create index on public.historico_precos (anuncio_id, criado_em desc);

create table public.buscas_salvas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.usuarios on delete cascade,
  nome text not null check (length(nome) between 1 and 120),
  filtros jsonb not null default '{}'::jsonb check (pg_column_size(filtros) <= 2048),
  alerta boolean not null default true,
  criado_em timestamptz not null default now()
);
create index on public.buscas_salvas (user_id, criado_em desc);
create index on public.buscas_salvas (alerta) where alerta;

create table public.alertas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.usuarios on delete cascade,
  tipo text not null check (tipo in ('busca_salva', 'favorito_preco')),
  anuncio_id uuid references public.anuncios on delete cascade,
  busca_id uuid references public.buscas_salvas on delete cascade,
  texto text not null check (length(texto) <= 300),
  chave text not null unique,
  lida_em timestamptz,
  push_enviado_em timestamptz,
  criado_em timestamptz not null default now()
);
create index on public.alertas (user_id, criado_em desc);
create index on public.alertas (push_enviado_em) where push_enviado_em is null;

alter table public.historico_precos enable row level security;
alter table public.buscas_salvas enable row level security;
alter table public.alertas enable row level security;
revoke all on public.historico_precos, public.buscas_salvas, public.alertas from anon, authenticated;
grant select on public.historico_precos to anon, authenticated;
grant select, insert, update, delete on public.buscas_salvas to authenticated;
grant select on public.alertas to authenticated;
grant update (lida_em) on public.alertas to authenticated; -- só marcar lido, nada de rearmar push
grant all on public.historico_precos, public.buscas_salvas, public.alertas to service_role;

-- histórico só de anúncio público (ou do próprio dono)
create policy ler on public.historico_precos for select using (
  exists (select 1 from public.anuncios a where a.id = anuncio_id
    and (private.anuncio_publico(a) or a.vendedor_id in (select private.meus_vendedores())))
);
create policy minhas on public.buscas_salvas for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy meus on public.alertas for select using (user_id = auth.uid());
create policy marcar on public.alertas for update
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- registra toda mudança de preço (e o preço de nascimento do anúncio)
-- só preço que o público viu entra no histórico: ajuste de rascunho não vira "baixa"
create or replace function private.registrar_preco() returns trigger
language plpgsql security definer set search_path = '' as $$
declare ultimo numeric;
begin
  if not private.anuncio_publico(new) then return new; end if;
  select preco_novo into ultimo from public.historico_precos
    where anuncio_id = new.id order by criado_em desc, id desc limit 1;
  if ultimo is null then
    insert into public.historico_precos (anuncio_id, preco_anterior, preco_novo) values (new.id, null, new.preco);
  elsif ultimo is distinct from new.preco then
    insert into public.historico_precos (anuncio_id, preco_anterior, preco_novo) values (new.id, ultimo, new.preco);
  end if;
  return new;
end $$;
create trigger historico_preco_ins after insert on public.anuncios
  for each row execute function private.registrar_preco();
create trigger historico_preco_upd after update of preco, status, em_revisao on public.anuncios
  for each row execute function private.registrar_preco();
-- anúncios públicos que já existiam ganham a linha inicial
insert into public.historico_precos (anuncio_id, preco_anterior, preco_novo, criado_em)
select a.id, null, a.preco, a.criado_em from public.anuncios a where private.anuncio_publico(a);

-- a busca salva casa com este anúncio? (mesmos filtros da vitrine, sem raio)
-- mesmo leitura da vitrine: "50.000,90" é cinquenta mil e noventa centavos
create or replace function private.numero_busca(p text) returns numeric
language plpgsql immutable set search_path = '' as $$
declare s text := regexp_replace(coalesce(p, ''), '[^0-9.,]', '', 'g');
begin
  if s = '' then return null; end if;
  if position(',' in s) > 0 then s := replace(replace(s, '.', ''), ',', '.');
  elsif s !~ '^[0-9]+\.[0-9]{1,2}$' then s := replace(s, '.', ''); end if;
  return s::numeric;
exception when others then return null;
end $$;

create or replace function private.casa_busca(p_filtros jsonb, a public.anuncios) returns boolean
language plpgsql stable security definer set search_path = '' as $$
declare v text; n numeric; termo text;
begin
  v := p_filtros->>'tipo';    if v in ('carro', 'moto') and a.tipo <> v then return false; end if;
  v := p_filtros->>'marca';   if coalesce(v, '') <> '' and a.marca <> v then return false; end if;
  v := p_filtros->>'cidade';  if coalesce(v, '') <> '' and a.cidade <> v then return false; end if;
  v := p_filtros->>'vendedor';
  if v in ('loja', 'autonomo') and not exists (
    select 1 from public.vendedores vd where vd.id = a.vendedor_id and vd.tipo = v) then return false; end if;
  n := private.numero_busca(p_filtros->>'de');
  if n is not null and a.preco < n then return false; end if;
  n := private.numero_busca(p_filtros->>'ate');
  if n is not null and a.preco > n then return false; end if;
  n := private.numero_busca(p_filtros->>'anode');
  if n is not null and a.ano < n then return false; end if;
  n := private.numero_busca(p_filtros->>'anoate');
  if n is not null and a.ano > n then return false; end if;
  n := private.numero_busca(p_filtros->>'km');
  if n is not null and a.km > n then return false; end if;
  foreach termo in array string_to_array(lower(translate(coalesce(p_filtros->>'q', ''),
      'ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑáàâãäéèêëíìîïóòôõöúùûüçñ',
      'AAAAAEEEEIIIIOOOOOUUUUCNaaaaaeeeeiiiiooooouuuucn')), ' ')
  loop
    if termo <> '' and a.busca not like '%' || replace(replace(replace(termo, '\', '\\'), '%', '\%'), '_', '\_') || '%'
       and not exists (select 1 from public.vendedores vd where vd.id = a.vendedor_id
         and lower(translate(vd.nome_publico,
           'ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑáàâãäéèêëíìîïóòôõöúùûüçñ',
           'AAAAAEEEEIIIIOOOOOUUUUCNaaaaaeeeeiiiiooooouuuucn'))
           like '%' || replace(replace(replace(termo, '\', '\\'), '%', '\%'), '_', '\_') || '%')
    then return false; end if;
  end loop;
  return true;
end $$;

create or replace function private.gerar_alertas() returns trigger
language plpgsql security definer set search_path = '' as $$
declare novo boolean; baixou boolean; carro text; preco_txt text;
begin
  if not private.anuncio_publico(new) then return new; end if;
  novo := tg_op = 'INSERT' or old.status <> 'ativo' or old.em_revisao;
  -- queda que importa: pelo menos 0,5% e R$ 50 (oscilar centavos não vira spam)
  baixou := tg_op = 'UPDATE' and new.preco <= old.preco * 0.995 and old.preco - new.preco >= 50;
  if not novo and not baixou then return new; end if;
  carro := new.marca || ' ' || new.modelo || ' ' || new.ano;
  preco_txt := 'R$ ' || replace(to_char(new.preco, 'FM999,999,990'), ',', '.');
  -- quem salvou uma busca que casa (menos o dono do anúncio)
  insert into public.alertas (user_id, tipo, anuncio_id, busca_id, texto, chave)
  select b.user_id, 'busca_salva', new.id, b.id,
    left(case when baixou and not novo
      then 'Baixou de preço na sua busca "' || b.nome || '": ' || carro || ' por ' || preco_txt || ' em ' || new.cidade || '.'
      else 'Novo na sua busca "' || b.nome || '": ' || carro || ' por ' || preco_txt || ' em ' || new.cidade || '.' end, 300),
    'busca:' || b.id || ':' || new.id || ':' || case when baixou and not novo then 'baixa:' || to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM-DD') else 'novo' end
  from public.buscas_salvas b
  where b.alerta and private.casa_busca(b.filtros, new)
    and not exists (select 1 from public.membros_vendedor m
      where m.user_id = b.user_id and m.vendedor_id = new.vendedor_id)
  on conflict (chave) do nothing;
  -- quem favoritou e o preço caiu
  if baixou then
    insert into public.alertas (user_id, tipo, anuncio_id, texto, chave)
    select f.user_id, 'favorito_preco', new.id,
      left('Seu favorito baixou: ' || carro || ' agora por ' || preco_txt || ' (era R$ ' || replace(to_char(old.preco, 'FM999,999,990'), ',', '.') || ').', 300),
      'fav:' || f.user_id || ':' || new.id || ':' || to_char(now() at time zone 'America/Sao_Paulo', 'YYYY-MM-DD')
    from public.favoritos f where f.anuncio_id = new.id
    on conflict (chave) do nothing;
  end if;
  return new;
end $$;
create trigger alertas_anuncio after insert or update of status, em_revisao, preco on public.anuncios
  for each row execute function private.gerar_alertas();

-- teto e formato da busca salva valem no banco, não só na tela
create or replace function private.regras_busca_salva() returns trigger
language plpgsql security definer set search_path = '' as $$
declare k text; v jsonb;
begin
  if jsonb_typeof(new.filtros) <> 'object' then raise exception 'Filtros inválidos'; end if;
  for k, v in select * from jsonb_each(new.filtros) loop
    if k not in ('q','tipo','marca','de','ate','anode','anoate','km','cidade','vendedor')
       or jsonb_typeof(v) <> 'string' or length(v #>> '{}') > 60 then
      raise exception 'Filtros inválidos';
    end if;
  end loop;
  if tg_op = 'INSERT' then
    perform pg_advisory_xact_lock(hashtextextended('buscas:' || new.user_id, 0));
    if (select count(*) from public.buscas_salvas where user_id = new.user_id) >= 20 then
      raise exception 'Você já tem 20 buscas salvas. Apague uma para salvar outra.';
    end if;
  end if;
  return new;
end $$;
create trigger regras_busca_salva before insert or update on public.buscas_salvas
  for each row execute function private.regras_busca_salva();

-- contagem de favoritos dos meus anúncios (a policy de favoritos é só do dono do favorito)
create or replace function public.contagem_favoritos()
returns table (anuncio_id uuid, total bigint)
language sql stable security definer set search_path = '' as $$
  select f.anuncio_id, count(*) from public.favoritos f
  join public.anuncios a on a.id = f.anuncio_id
  where a.vendedor_id in (select private.meus_vendedores())
  group by f.anuncio_id
$$;
revoke all on function public.contagem_favoritos() from public, anon;
grant execute on function public.contagem_favoritos() to authenticated;
