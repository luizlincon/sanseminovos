-- Chat interno, localização, loja digital, fotos sem repetição e limite de tentativas.

---------------------------------------------------------------- localização
create table public.cidades (nome text primary key, lat double precision not null, lng double precision not null);
insert into public.cidades values
 ('Brasília',-15.794,-47.883),('Águas Claras',-15.84,-48.026),('Ceilândia',-15.819,-48.108),('Gama',-16.016,-48.064),
 ('Guará',-15.82,-47.98),('Núcleo Bandeirante',-15.871,-47.968),('Planaltina',-15.62,-47.65),('Recanto das Emas',-15.907,-48.063),
 ('Samambaia',-15.876,-48.084),('Santa Maria',-16.019,-48.013),('São Sebastião',-15.902,-47.77),('Sobradinho',-15.65,-47.79),
 ('Sudoeste',-15.797,-47.926),('Taguatinga',-15.833,-48.057),('Vicente Pires',-15.805,-48.03),('Águas Lindas de Goiás',-15.767,-48.281),
 ('Luziânia',-16.253,-47.95),('Valparaíso de Goiás',-16.065,-47.975);
alter table public.cidades enable row level security;
revoke all on public.cidades from anon, authenticated;
grant select on public.cidades to anon, authenticated;
grant all on public.cidades to service_role;
create policy ler on public.cidades for select using (true);

alter table public.anuncios
  add column lat double precision check (lat between -34 and 6),
  add column lng double precision check (lng between -75 and -34);
grant insert (lat, lng), update (lat, lng) on public.anuncios to authenticated;

-- ~1 km de precisão: nunca guarda o endereço exato de quem vende
create or replace function private.coordenadas() returns trigger language plpgsql security definer set search_path = '' as $$
declare c public.cidades;
begin
  if new.lat is null or new.lng is null
     or (tg_op = 'UPDATE' and new.cidade <> old.cidade and new.lat is not distinct from old.lat and new.lng is not distinct from old.lng) then
    select * into c from public.cidades where nome = new.cidade;
    new.lat := c.lat; new.lng := c.lng;
  end if;
  new.lat := round(new.lat::numeric, 2); new.lng := round(new.lng::numeric, 2);
  return new;
end $$;
create trigger coordenadas before insert or update on public.anuncios for each row execute function private.coordenadas();

create or replace function public.km_entre(a_lat double precision, a_lng double precision, b_lat double precision, b_lng double precision)
returns double precision language sql immutable as $$
  select 12742 * asin(least(1, sqrt(power(sin(radians(b_lat-a_lat)/2),2)
    + cos(radians(a_lat)) * cos(radians(b_lat)) * power(sin(radians(b_lng-a_lng)/2),2)))) $$;

create or replace function public.anuncios_perto(p_lat double precision, p_lng double precision, p_raio double precision)
returns setof public.anuncios language sql stable security invoker set search_path = '' as $$
  select * from public.anuncios a where a.status = 'ativo' and public.km_entre(p_lat, p_lng, a.lat, a.lng) <= p_raio $$;

---------------------------------------------------------------- loja digital
alter table public.vendedores
  add column logo_path text,
  add column capa_path text,
  add column saudacao_chat text not null default '' check (length(saudacao_chat) <= 500);
grant select (logo_path, capa_path) on public.vendedores to anon;
grant update (saudacao_chat) on public.vendedores to authenticated;

create or replace function public.alterar_endereco_loja(p_slug text) returns void
language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  select m.vendedor_id into v from public.membros_vendedor m where m.user_id = auth.uid();
  perform private.meu(v);
  if p_slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' or length(p_slug) not between 3 and 40 then
    raise exception 'Use de 3 a 40 letras minúsculas, números e hífens';
  end if;
  if exists (select 1 from public.vendedores where slug = p_slug and id <> v) then
    raise exception 'Esse endereço já está em uso';
  end if;
  update public.vendedores set slug = p_slug where id = v;
end $$;

---------------------------------------------------------------- fotos
alter table public.fotos_anuncio add column hash text;
create unique index foto_repetida on public.fotos_anuncio (anuncio_id, hash) where hash is not null;

---------------------------------------------------------------- tentativas de login e cadastro
create or replace function public.limitar_acao(p_chave text, p_max int, p_segundos int) returns void
language plpgsql security definer set search_path = '' as $$
begin perform private.limitar(p_chave, p_max, p_segundos); end $$;

---------------------------------------------------------------- chat
create table public.conversas (
  id uuid primary key default gen_random_uuid(),
  anuncio_id uuid references public.anuncios on delete set null,
  vendedor_id uuid not null references public.vendedores on delete cascade,
  comprador_id uuid not null references public.usuarios on delete cascade,
  comprador_nome text not null,
  cliente_id uuid references public.clientes_crm on delete set null,
  ultima_em timestamptz not null default now(),
  ultima_de_vendedor boolean not null default false,
  lida_comprador_em timestamptz,
  lida_vendedor_em timestamptz,
  criado_em timestamptz not null default now(),
  unique (comprador_id, anuncio_id)
);
create index on public.conversas (vendedor_id, ultima_em desc);
create table public.mensagens (
  id bigint generated always as identity primary key,
  conversa_id uuid not null references public.conversas on delete cascade,
  de_vendedor boolean not null,
  automatica boolean not null default false,
  texto text not null check (length(texto) between 1 and 1000),
  criado_em timestamptz not null default now()
);
create index on public.mensagens (conversa_id, id);

alter table public.conversas enable row level security;
alter table public.mensagens enable row level security;
revoke all on public.conversas, public.mensagens from anon, authenticated;
grant select on public.conversas, public.mensagens to authenticated;
grant all on public.conversas, public.mensagens to service_role;
create policy ler on public.conversas for select
  using (comprador_id = auth.uid() or vendedor_id in (select private.meus_vendedores()));
create policy ler on public.mensagens for select
  using (exists (select 1 from public.conversas c where c.id = conversa_id));

-- Primeira mensagem: cria a conversa, o cliente no CRM e a saudação da loja.
create or replace function public.iniciar_conversa(
  p_anuncio uuid, p_texto text, p_telefone text default null, p_consentiu boolean default false,
  p_pagamento text default '', p_orcamento numeric default null, p_troca text default ''
) returns uuid language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); u public.usuarios; a public.anuncios; v public.vendedores;
  tel text; cid uuid; conv uuid; novo_cliente boolean := false; txt text := trim(coalesce(p_texto,''));
begin
  if uid is null then raise exception 'Entre na sua conta'; end if;
  if length(txt) not between 1 and 1000 then raise exception 'Escreva uma mensagem de até 1000 caracteres'; end if;
  select * into a from public.anuncios where id = p_anuncio;
  if a.id is null or not private.anuncio_publico(a) then raise exception 'Anúncio indisponível'; end if;
  select * into v from public.vendedores where id = a.vendedor_id;
  if exists (select 1 from public.membros_vendedor where user_id = uid and vendedor_id = v.id) then
    raise exception 'Este anúncio é seu';
  end if;

  select id into conv from public.conversas where comprador_id = uid and anuncio_id = a.id;
  if conv is not null then
    perform public.enviar_chat(conv, txt);
    return conv;
  end if;

  perform private.limitar('conversa:' || uid, 10, 3600);
  select * into u from public.usuarios where id = uid;
  tel := private.tel(coalesce(nullif(private.so_digitos(p_telefone),''), u.telefone));
  if tel is null or length(tel) not in (12,13) then raise exception 'Informe seu WhatsApp com DDD'; end if;
  update public.usuarios set telefone = tel where id = uid and telefone is null;

  select id into cid from public.clientes_crm k
    where k.vendedor_id = v.id and private.chave_tel(k.telefone) = private.chave_tel(tel) limit 1;
  if cid is null then
    insert into public.clientes_crm (vendedor_id, nome, telefone, interesse, origem, anuncio_origem_id,
      pagamento, orcamento, troca_modelo, consentimento_em, consentimento_origem, consentimento_texto)
    values (v.id, coalesce(nullif(u.nome,''),'Comprador'), tel, a.marca||' '||a.modelo||' '||a.ano, 'marketplace', a.id,
      case when p_pagamento in ('avista','financiado','troca') then p_pagamento else '' end,
      case when p_orcamento between 0 and 99999999 then p_orcamento end, left(coalesce(p_troca,''),80),
      case when p_consentiu then now() end, case when p_consentiu then 'formulario_site' end,
      case when p_consentiu then 'Aceito que o vendedor entre em contato comigo pelo WhatsApp sobre este veículo.' end)
    returning id into cid;
    novo_cliente := true;
  else
    update public.clientes_crm set
      pagamento = case when pagamento = '' and p_pagamento in ('avista','financiado','troca') then p_pagamento else pagamento end,
      orcamento = coalesce(orcamento, case when p_orcamento between 0 and 99999999 then p_orcamento end),
      troca_modelo = case when troca_modelo = '' then left(coalesce(p_troca,''),80) else troca_modelo end
    where id = cid;
  end if;
  insert into public.cliente_anuncios values (v.id, cid, a.id, case when novo_cliente then 'origem' else 'perguntou' end)
    on conflict do nothing;

  insert into public.conversas (anuncio_id, vendedor_id, comprador_id, comprador_nome, cliente_id, lida_comprador_em)
  values (a.id, v.id, uid, coalesce(nullif(split_part(u.nome,' ',1),''),'Comprador'), cid, now()) returning id into conv;
  insert into public.mensagens (conversa_id, de_vendedor, texto) values (conv, false, txt);
  if v.saudacao_chat <> '' then
    insert into public.mensagens (conversa_id, de_vendedor, automatica, texto) values (conv, true, true, v.saudacao_chat);
  end if;
  insert into public.interacoes (vendedor_id, cliente_id, tipo, resumo, autor)
    values (v.id, cid, 'lead', 'Chat: ' || left(txt,500), null);
  insert into public.leads (vendedor_id, anuncio_id, user_id, tipo, origem, cliente_id)
    values (v.id, a.id, uid, 'whatsapp', 'chat', cid);
  insert into public.notificacoes (vendedor_id, cliente_id, texto)
    values (v.id, cid, 'Nova conversa no chat sobre ' || a.marca || ' ' || a.modelo);
  return conv;
end $$;

create or replace function public.enviar_chat(p_conversa uuid, p_texto text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); c public.conversas; vendedor boolean; txt text := trim(coalesce(p_texto,''));
begin
  select * into c from public.conversas where id = p_conversa;
  vendedor := c.vendedor_id in (select private.meus_vendedores());
  if c.id is null or (c.comprador_id <> uid and not vendedor) then raise exception 'Acesso restrito'; end if;
  if length(txt) not between 1 and 1000 then raise exception 'Escreva uma mensagem de até 1000 caracteres'; end if;
  if exists (select 1 from public.vendedores where id = c.vendedor_id and status = 'banido') then
    raise exception 'Conversa encerrada pela moderação';
  end if;
  perform private.limitar('chat:' || uid, 20, 60);
  insert into public.mensagens (conversa_id, de_vendedor, texto) values (c.id, coalesce(vendedor,false), txt);
  update public.conversas set ultima_em = now(), ultima_de_vendedor = coalesce(vendedor,false),
    lida_vendedor_em = case when vendedor then now() else lida_vendedor_em end,
    lida_comprador_em = case when vendedor then lida_comprador_em else now() end
    where id = c.id;
end $$;

create or replace function public.marcar_lida(p_conversa uuid) returns void
language sql security definer set search_path = '' as $$
  update public.conversas set
    lida_vendedor_em = case when vendedor_id in (select private.meus_vendedores()) then now() else lida_vendedor_em end,
    lida_comprador_em = case when comprador_id = auth.uid() then now() else lida_comprador_em end
  where id = p_conversa and (comprador_id = auth.uid() or vendedor_id in (select private.meus_vendedores())) $$;

-- apagar o cliente também apaga as conversas dele com a loja
create or replace function public.apagar_cliente(p_cliente uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  select vendedor_id into v from public.clientes_crm where id = p_cliente;
  perform private.meu(v);
  update public.whatsapp_envios set texto = '[apagado]', telefone = null,
    status = case when status = 'na_fila' then 'cancelado' else status end where cliente_id = p_cliente;
  delete from public.conversas where cliente_id = p_cliente;
  insert into public.auditoria_acessos (vendedor_id, user_id, cliente_id, acao) values (v, auth.uid(), p_cliente, 'apagou');
  delete from public.clientes_crm where id = p_cliente;
end $$;

---------------------------------------------------------------- quem pode chamar
revoke execute on function public.km_entre(double precision,double precision,double precision,double precision),
  public.anuncios_perto(double precision,double precision,double precision), public.alterar_endereco_loja(text),
  public.limitar_acao(text,int,int), public.iniciar_conversa(uuid,text,text,boolean,text,numeric,text),
  public.enviar_chat(uuid,text), public.marcar_lida(uuid) from public, anon, authenticated;
grant execute on function public.km_entre(double precision,double precision,double precision,double precision),
  public.anuncios_perto(double precision,double precision,double precision) to anon, authenticated, service_role;
grant execute on function public.alterar_endereco_loja(text), public.iniciar_conversa(uuid,text,text,boolean,text,numeric,text),
  public.enviar_chat(uuid,text), public.marcar_lida(uuid) to authenticated;
grant execute on function public.limitar_acao(text,int,int) to service_role;
