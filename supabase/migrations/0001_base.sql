-- San Seminovos: esquema base, regras de acesso e regras de negócio no banco.
create schema if not exists private;

create or replace function private.so_digitos(t text) returns text
language sql immutable as $$ select regexp_replace(coalesce(t,''), '\D', '', 'g') $$;

-- Telefone brasileiro sempre como 55 + DDD + número.
create or replace function private.tel(t text) returns text
language sql immutable as $$
  select case when length(private.so_digitos(t)) in (10,11) then '55' || private.so_digitos(t)
              else nullif(private.so_digitos(t),'') end $$;

-- Mesmo número com ou sem o nono dígito: DDD + 8 finais.
create or replace function private.chave_tel(t text) returns text
language sql immutable as $$ select case when left(t,2) = '55' then left(t,4) || right(t,8) else t end $$;

create or replace function private.hash(t text) returns text
language sql immutable as $$ select encode(sha256(convert_to(t,'UTF8')),'hex') $$;

---------------------------------------------------------------- contas
create table public.usuarios (
  id uuid primary key references auth.users on delete cascade,
  nome text not null default '' check (length(nome) <= 120),
  telefone text check (telefone is null or length(telefone) between 12 and 13),
  telefone_confirmado_em timestamptz,
  is_admin boolean not null default false,
  aceite_termos_em timestamptz,
  criado_em timestamptz not null default now()
);

create table public.configuracoes (
  chave text primary key,
  valor numeric not null,
  descricao text not null
);
insert into public.configuracoes values
  ('limite_anuncios_autonomo', 3, 'Anúncios ativos ou pausados do autônomo no plano grátis'),
  ('min_fotos', 3, 'Fotos mínimas para publicar'),
  ('alerta_preco_percentual', 30, 'Percentual abaixo da referência que manda o anúncio para revisão');

create table public.vendedores (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null unique references public.usuarios on delete cascade,
  tipo text not null check (tipo in ('loja','autonomo')),
  nome_publico text not null check (length(nome_publico) between 2 and 80),
  slug text not null unique,
  cidade text not null check (length(cidade) <= 60),
  whatsapp text not null check (length(whatsapp) between 12 and 13),
  descricao text not null default '' check (length(descricao) <= 1000),
  status text not null default 'pendente' check (status in ('pendente','aprovado','recusado','banido')),
  motivo_status text,
  verificado_em timestamptz,
  criado_em timestamptz not null default now()
);

create table public.lojas (
  vendedor_id uuid primary key references public.vendedores on delete cascade,
  cnpj text not null unique check (cnpj ~ '^\d{14}$'),
  endereco text not null,
  responsavel text not null,
  horario text not null default '',
  fachada_path text
);

create table public.vendedores_autonomos (
  vendedor_id uuid primary key references public.vendedores on delete cascade,
  cpf text not null unique check (cpf ~ '^\d{11}$'),
  identidade_conferida boolean not null default false,
  limite_anuncios int check (limite_anuncios >= 0)
);

create table public.membros_vendedor (
  vendedor_id uuid not null references public.vendedores on delete cascade,
  user_id uuid not null references public.usuarios on delete cascade,
  primary key (vendedor_id, user_id)
);

create table public.documentos_banidos (
  documento_hash text primary key,
  motivo text not null,
  criado_em timestamptz not null default now()
);

create or replace function private.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce((select is_admin from public.usuarios where id = auth.uid()), false) $$;

create or replace function private.meus_vendedores() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select m.vendedor_id from public.membros_vendedor m
  join public.vendedores v on v.id = m.vendedor_id
  where m.user_id = auth.uid() and v.status <> 'banido' $$;

create or replace function private.novo_usuario() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.usuarios (id, nome, aceite_termos_em)
  values (new.id, left(coalesce(new.raw_user_meta_data->>'nome',''),120), now());
  return new;
end $$;
create trigger novo_usuario after insert on auth.users for each row execute function private.novo_usuario();

---------------------------------------------------------------- marketplace
create table public.anuncios (
  id uuid primary key default gen_random_uuid(),
  codigo text not null unique default upper(substr(replace(gen_random_uuid()::text,'-',''),1,8)),
  vendedor_id uuid not null references public.vendedores on delete cascade,
  tipo text not null check (tipo in ('carro','moto')),
  marca text not null check (length(marca) between 2 and 40),
  modelo text not null check (length(modelo) between 1 and 60),
  versao text not null default '' check (length(versao) <= 60),
  ano int not null check (ano between 1950 and 2100),
  km int not null check (km between 0 and 2000000),
  preco numeric(12,2) not null check (preco > 0 and preco < 100000000),
  cidade text not null check (length(cidade) <= 60),
  cambio text not null default '' check (cambio in ('','manual','automatico')),
  combustivel text not null default '' check (combustivel in ('','flex','gasolina','etanol','diesel','eletrico','hibrido','gnv')),
  descricao text not null default '' check (length(descricao) <= 3000),
  status text not null default 'rascunho' check (status in ('rascunho','ativo','pausado','vendido','removido')),
  em_revisao boolean not null default false,
  destaque boolean not null default false,
  visualizacoes int not null default 0,
  publicado_em timestamptz,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);
create index on public.anuncios (status, publicado_em desc);
create index on public.anuncios (vendedor_id);
create index on public.anuncios (marca, preco);

create table public.fotos_anuncio (
  id uuid primary key default gen_random_uuid(),
  anuncio_id uuid not null references public.anuncios on delete cascade,
  path text not null unique,
  ordem int not null default 0,
  capa boolean not null default false,
  criado_em timestamptz not null default now()
);
create index on public.fotos_anuncio (anuncio_id, ordem);
create unique index uma_capa on public.fotos_anuncio (anuncio_id) where capa;

create table public.referencias_preco (
  id uuid primary key default gen_random_uuid(),
  marca text not null, modelo text not null, ano int not null,
  valor numeric(12,2) not null check (valor > 0),
  fonte text not null,
  unique (marca, modelo, ano)
);

create or replace function private.regras_anuncio() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v public.vendedores; lim int; usados int; ref numeric; pct numeric;
begin
  new.atualizado_em := now();
  if tg_op = 'UPDATE' then
    if old.vendedor_id <> new.vendedor_id then raise exception 'Anúncio não muda de dono'; end if;
    if old.status = 'removido' and new.status <> 'removido' and not private.is_admin() then
      raise exception 'Anúncio removido pela moderação';
    end if;
  end if;

  if new.status in ('ativo','pausado') and (tg_op = 'INSERT' or old.status not in ('ativo','pausado')) then
    -- trava o vendedor para duas publicações simultâneas não furarem o limite
    select * into v from public.vendedores where id = new.vendedor_id for update;
    if v.status <> 'aprovado' then raise exception 'Sua verificação precisa ser aprovada antes de publicar'; end if;
    if (select count(*) from public.fotos_anuncio f where f.anuncio_id = new.id)
       < (select valor from public.configuracoes where chave='min_fotos') then
      raise exception 'Envie pelo menos % fotos reais do veículo',
        (select valor::int from public.configuracoes where chave='min_fotos');
    end if;
    if v.tipo = 'autonomo' then
      select coalesce(a.limite_anuncios, (select valor::int from public.configuracoes where chave='limite_anuncios_autonomo'))
        into lim from public.vendedores_autonomos a where a.vendedor_id = v.id;
      select count(*) into usados from public.anuncios x
        where x.vendedor_id = v.id and x.status in ('ativo','pausado') and x.id <> new.id;
      if usados >= lim then
        raise exception 'Limite de % anúncios grátis atingido. Marque um como vendido ou remova para publicar outro', lim;
      end if;
    end if;
    new.publicado_em := coalesce(new.publicado_em, now());
  end if;

  -- alerta antifraude: só quando há referência cadastrada pelo admin
  if tg_op = 'INSERT' or new.preco <> old.preco or new.marca <> old.marca or new.modelo <> old.modelo
     or new.ano <> old.ano or (new.status = 'ativo' and old.status = 'rascunho') then
    select valor into ref from public.referencias_preco r
      where lower(r.marca)=lower(new.marca) and lower(r.modelo)=lower(new.modelo) and r.ano=new.ano;
    select valor into pct from public.configuracoes where chave='alerta_preco_percentual';
    if ref is not null and new.preco < ref * (1 - pct/100) then new.em_revisao := true; end if;
  end if;
  return new;
end $$;
create trigger regras_anuncio before insert or update on public.anuncios
  for each row execute function private.regras_anuncio();

create or replace function private.regras_foto() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform 1 from public.anuncios where id = new.anuncio_id for update;
    if (select count(*) from public.fotos_anuncio where anuncio_id = new.anuncio_id) >= 20 then
      raise exception 'Máximo de 20 fotos';
    end if;
    return new;
  end if;
  if exists (select 1 from public.anuncios a where a.id = old.anuncio_id and a.status in ('ativo','pausado'))
     and (select count(*) from public.fotos_anuncio where anuncio_id = old.anuncio_id)
         <= (select valor from public.configuracoes where chave='min_fotos') then
    raise exception 'Anúncio publicado não pode ficar abaixo do mínimo de fotos';
  end if;
  return old;
end $$;
create trigger regras_foto_ins before insert on public.fotos_anuncio for each row execute function private.regras_foto();
-- só em exclusão direta; exclusão em cascata do anúncio passa (o anúncio já não existe)
create trigger regras_foto_del before delete on public.fotos_anuncio for each row execute function private.regras_foto();

create or replace function private.anuncio_publico(a public.anuncios) returns boolean
language sql stable security definer set search_path = '' as $$
  select a.status = 'ativo' and not a.em_revisao
     and exists (select 1 from public.vendedores v where v.id = a.vendedor_id and v.status = 'aprovado') $$;

create table public.favoritos (
  user_id uuid not null default auth.uid() references public.usuarios on delete cascade,
  anuncio_id uuid not null references public.anuncios on delete cascade,
  criado_em timestamptz not null default now(),
  primary key (user_id, anuncio_id)
);

create table public.leads (
  id uuid primary key default gen_random_uuid(),
  vendedor_id uuid not null references public.vendedores on delete cascade,
  anuncio_id uuid references public.anuncios on delete set null,
  user_id uuid references public.usuarios on delete set null,
  tipo text not null check (tipo in ('whatsapp','simulacao','testdrive')),
  origem text not null default 'anuncio',
  cliente_id uuid,
  criado_em timestamptz not null default now()
);
create index on public.leads (vendedor_id, criado_em desc);

create table public.avaliacoes (
  id uuid primary key default gen_random_uuid(),
  vendedor_id uuid not null references public.vendedores on delete cascade,
  user_id uuid not null references public.usuarios on delete cascade,
  autor text not null,
  nota int not null check (nota between 1 and 5),
  comentario text not null default '' check (length(comentario) <= 500),
  criado_em timestamptz not null default now(),
  unique (vendedor_id, user_id)
);

create table public.denuncias (
  id uuid primary key default gen_random_uuid(),
  anuncio_id uuid not null references public.anuncios on delete cascade,
  motivo text not null check (length(motivo) between 3 and 60),
  detalhe text not null default '' check (length(detalhe) <= 1000),
  status text not null default 'aberta' check (status in ('aberta','procedente','improcedente')),
  criado_em timestamptz not null default now()
);

create table public.moderacao (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references public.usuarios,
  alvo_tipo text not null check (alvo_tipo in ('vendedor','anuncio','denuncia')),
  alvo_id uuid not null,
  decisao text not null,
  motivo text not null default '',
  criado_em timestamptz not null default now()
);

-- Estrutura para o futuro. Nada é cobrado no MVP.
create table public.planos (codigo text primary key, nome text not null, ativo boolean not null default false);
create table public.assinaturas (
  vendedor_id uuid primary key references public.vendedores on delete cascade,
  plano text not null references public.planos, desde timestamptz not null default now());
insert into public.planos values ('gratis','Grátis',true), ('loja_pro','Loja Pro',false);

create table public.limites_taxa (chave text not null, janela timestamptz not null, n int not null default 0, primary key (chave, janela));
create or replace function private.limitar(p_chave text, p_max int, p_segundos int) returns void
language plpgsql security definer set search_path = '' as $$
declare j timestamptz := to_timestamp(floor(extract(epoch from now())/p_segundos)*p_segundos); c int;
begin
  insert into public.limites_taxa values (p_chave, j, 1)
  on conflict (chave, janela) do update set n = public.limites_taxa.n + 1 returning n into c;
  if c > p_max then raise exception 'Muitas tentativas. Aguarde um pouco'; end if;
end $$;

---------------------------------------------------------------- CRM
create table public.funil_etapas (codigo text primary key, nome text not null, ordem int not null);
insert into public.funil_etapas values
  ('novo','Novo lead',1), ('conversando','Conversando',2), ('visita','Visita / test drive',3),
  ('proposta','Proposta',4), ('financiamento','Financiamento',5), ('fechado','Fechado',6), ('perdido','Perdido',7);

create table public.clientes_crm (
  id uuid primary key default gen_random_uuid(),
  vendedor_id uuid not null references public.vendedores on delete cascade,
  nome text not null check (length(nome) between 1 and 120),
  telefone text not null check (length(telefone) between 10 and 15),
  email text check (length(email) <= 160),
  interesse text not null default '' check (length(interesse) <= 160),
  orcamento numeric(12,2) check (orcamento >= 0),
  pagamento text not null default '' check (pagamento in ('','avista','financiado','troca')),
  troca_modelo text not null default '', troca_ano int, troca_valor numeric(12,2),
  cidade text not null default '',
  origem text not null default 'balcao' check (origem in ('marketplace','balcao','indicacao','instagram','whatsapp','outro')),
  anuncio_origem_id uuid references public.anuncios on delete set null,
  etapa text not null default 'novo' references public.funil_etapas,
  motivo_perda text,
  etapa_desde timestamptz not null default now(),
  consentimento_em timestamptz,
  consentimento_origem text,
  consentimento_texto text,
  opt_out_em timestamptz,
  ultima_recebida_em timestamptz,
  ultima_enviada_em timestamptz,
  criado_em timestamptz not null default now(),
  unique (vendedor_id, telefone),
  unique (id, vendedor_id)
);

create table public.opt_outs (
  vendedor_id uuid not null references public.vendedores on delete cascade,
  telefone_hash text not null,
  criado_em timestamptz not null default now(),
  primary key (vendedor_id, telefone_hash)
);

create table public.historico_etapas (
  id bigint generated always as identity primary key,
  vendedor_id uuid not null, cliente_id uuid not null,
  de text, para text not null, motivo text, autor uuid,
  criado_em timestamptz not null default now(),
  foreign key (cliente_id, vendedor_id) references public.clientes_crm (id, vendedor_id) on delete cascade
);

create table public.interacoes (
  id uuid primary key default gen_random_uuid(),
  vendedor_id uuid not null, cliente_id uuid not null,
  tipo text not null check (tipo in ('ligacao','whatsapp_enviado','whatsapp_recebido','visita','proposta','anotacao','lead')),
  resumo text not null default '' check (length(resumo) <= 2000),
  autor uuid default auth.uid(),
  criado_em timestamptz not null default now(),
  foreign key (cliente_id, vendedor_id) references public.clientes_crm (id, vendedor_id) on delete cascade
);
create index on public.interacoes (cliente_id, criado_em desc);

create table public.tarefas_lembretes (
  id uuid primary key default gen_random_uuid(),
  vendedor_id uuid not null, cliente_id uuid not null,
  titulo text not null check (length(titulo) between 1 and 160),
  tipo text not null check (tipo in ('ligar','whatsapp','visita','financiamento')),
  vence_em timestamptz not null,
  status text not null default 'aberta' check (status in ('aberta','concluida','cancelada')),
  recorrencia text not null default '' check (recorrencia in ('','diaria','semanal','mensal')),
  lembrete_enviado_em timestamptz,
  criado_em timestamptz not null default now(),
  foreign key (cliente_id, vendedor_id) references public.clientes_crm (id, vendedor_id) on delete cascade
);
create index on public.tarefas_lembretes (status, vence_em);

create table public.etiquetas (
  id uuid primary key default gen_random_uuid(),
  vendedor_id uuid not null references public.vendedores on delete cascade,
  nome text not null check (length(nome) between 1 and 30),
  unique (vendedor_id, nome), unique (id, vendedor_id)
);
create table public.cliente_etiquetas (
  vendedor_id uuid not null, cliente_id uuid not null, etiqueta_id uuid not null,
  primary key (cliente_id, etiqueta_id),
  foreign key (cliente_id, vendedor_id) references public.clientes_crm (id, vendedor_id) on delete cascade,
  foreign key (etiqueta_id, vendedor_id) references public.etiquetas (id, vendedor_id) on delete cascade
);
create table public.cliente_anuncios (
  vendedor_id uuid not null, cliente_id uuid not null,
  anuncio_id uuid not null references public.anuncios on delete cascade,
  relacao text not null check (relacao in ('origem','perguntou','favoritou')),
  primary key (cliente_id, anuncio_id, relacao),
  foreign key (cliente_id, vendedor_id) references public.clientes_crm (id, vendedor_id) on delete cascade
);

create table public.notificacoes (
  id uuid primary key default gen_random_uuid(),
  vendedor_id uuid not null references public.vendedores on delete cascade,
  cliente_id uuid references public.clientes_crm on delete cascade,
  texto text not null,
  chave text unique,
  lida_em timestamptz,
  criado_em timestamptz not null default now()
);

create table public.auditoria_acessos (
  id bigint generated always as identity primary key,
  vendedor_id uuid not null, user_id uuid, cliente_id uuid,
  acao text not null, criado_em timestamptz not null default now()
);

create or replace function private.regras_cliente() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  new.telefone := private.tel(new.telefone);
  if tg_op = 'INSERT' then
    if exists (select 1 from public.opt_outs o where o.vendedor_id = new.vendedor_id and o.telefone_hash = private.hash(private.chave_tel(new.telefone))) then
      new.opt_out_em := now();
    end if;
  else
    if new.vendedor_id <> old.vendedor_id then raise exception 'Cliente não muda de loja'; end if;
    -- opt-out não se desfaz pela tela
    if old.opt_out_em is not null then new.opt_out_em := old.opt_out_em; end if;
    -- consentimento é do número: trocou o telefone, precisa registrar de novo
    if new.telefone <> old.telefone then
      if old.opt_out_em is not null then raise exception 'Cliente em opt-out: o telefone não pode ser alterado'; end if;
      new.consentimento_em := null; new.consentimento_origem := null; new.consentimento_texto := null;
      if exists (select 1 from public.opt_outs o where o.vendedor_id = new.vendedor_id and o.telefone_hash = private.hash(private.chave_tel(new.telefone))) then
        new.opt_out_em := now();
      end if;
    end if;
    if new.etapa <> old.etapa then new.etapa_desde := now(); end if;
  end if;
  if new.etapa = 'perdido' and coalesce(trim(new.motivo_perda),'') = '' then raise exception 'Informe o motivo da perda'; end if;
  if new.etapa <> 'perdido' then new.motivo_perda := null; end if;
  return new;
end $$;
create trigger regras_cliente before insert or update on public.clientes_crm for each row execute function private.regras_cliente();

create or replace function private.apos_cliente() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.etapa <> old.etapa then
    insert into public.historico_etapas (vendedor_id, cliente_id, de, para, motivo, autor)
    values (new.vendedor_id, new.id, case when tg_op='UPDATE' then old.etapa end, new.etapa, new.motivo_perda, auth.uid());
  end if;
  if new.opt_out_em is not null and (tg_op = 'INSERT' or old.opt_out_em is null) then
    insert into public.opt_outs values (new.vendedor_id, private.hash(private.chave_tel(new.telefone))) on conflict do nothing;
    update public.whatsapp_envios set status = 'cancelado', erro = 'opt-out'
      where cliente_id = new.id and destino = 'cliente' and status = 'na_fila';
  end if;
  return null;
end $$;

---------------------------------------------------------------- WhatsApp
create table public.whatsapp_instancias (
  id uuid primary key default gen_random_uuid(),
  vendedor_id uuid not null unique references public.vendedores on delete cascade,
  nome_instancia text not null unique,
  numero text,
  status text not null default 'desconectado' check (status in ('desconectado','pareando','conectado')),
  conectado_em timestamptz,
  ultimo_erro text,
  erros_seguidos int not null default 0,
  pausado_em timestamptz,
  limite_hora int not null default 10 check (limite_hora between 1 and 30),
  limite_dia int not null default 40 check (limite_dia between 1 and 150),
  intervalo_seg int not null default 90 check (intervalo_seg between 30 and 3600),
  hora_inicio int not null default 9 check (hora_inicio between 7 and 20),
  hora_fim int not null default 18 check (hora_fim between 8 and 21),
  numero_lembrete text check (length(numero_lembrete) between 12 and 13),
  check (hora_fim > hora_inicio)
);

create table public.whatsapp_templates (
  id uuid primary key default gen_random_uuid(),
  vendedor_id uuid not null references public.vendedores on delete cascade,
  nome text not null check (length(nome) between 1 and 60),
  texto text not null check (length(texto) between 1 and 1000),
  ativo boolean not null default true,
  aprovado_em timestamptz,
  unique (id, vendedor_id)
);
-- mudou o texto, precisa aprovar de novo
create or replace function private.regras_template() returns trigger language plpgsql set search_path = '' as $$
begin
  if new.texto <> old.texto and new.aprovado_em is not distinct from old.aprovado_em then new.aprovado_em := null; end if;
  return new;
end $$;
create trigger regras_template before update on public.whatsapp_templates for each row execute function private.regras_template();

create table public.whatsapp_regras (
  id uuid primary key default gen_random_uuid(),
  vendedor_id uuid not null, template_id uuid not null,
  gatilho text not null check (gatilho in ('sem_resposta','financiamento_retorno','testdrive_vespera')),
  dias int not null default 2 check (dias between 1 and 30),
  ativa boolean not null default true,
  unique (vendedor_id, gatilho),
  foreign key (template_id, vendedor_id) references public.whatsapp_templates (id, vendedor_id) on delete cascade
);

create table public.whatsapp_envios (
  id uuid primary key default gen_random_uuid(),
  vendedor_id uuid not null references public.vendedores on delete cascade,
  cliente_id uuid references public.clientes_crm on delete set null,
  destino text not null check (destino in ('cliente','lojista')),
  telefone text,
  template_id uuid references public.whatsapp_templates on delete set null,
  regra_id uuid references public.whatsapp_regras on delete set null,
  texto text not null,
  agendado_para timestamptz not null default now(),
  status text not null default 'na_fila' check (status in ('na_fila','enviando','enviado','erro','cancelado')),
  tentativas int not null default 0,
  erro text,
  aprovado_por uuid,
  chave text unique,
  reservado_em timestamptz,
  enviado_em timestamptz,
  criado_em timestamptz not null default now()
);
create index on public.whatsapp_envios (status, agendado_para);

create trigger apos_cliente after insert or update on public.clientes_crm for each row execute function private.apos_cliente();

create table public.whatsapp_recebidas (
  id uuid primary key default gen_random_uuid(),
  instancia_id uuid not null references public.whatsapp_instancias on delete cascade,
  vendedor_id uuid not null,
  mensagem_id text not null,
  remetente text,
  mensagem text,
  cliente_id uuid references public.clientes_crm on delete cascade,
  processado_em timestamptz not null default now(),
  unique (instancia_id, mensagem_id)
);

create table public.auditoria_envios (
  id bigint generated always as identity primary key,
  envio_id uuid, vendedor_id uuid not null, cliente_id uuid,
  aprovado_por uuid, regra_id uuid, template_id uuid,
  consentimento_em timestamptz,
  resultado text not null,
  criado_em timestamptz not null default now()
);

---------------------------------------------------------------- permissões (negar por padrão)
do $$ declare t record; begin
  for t in select tablename from pg_tables where schemaname='public' loop
    execute format('alter table public.%I enable row level security', t.tablename);
    execute format('revoke all on public.%I from anon, authenticated', t.tablename);
  end loop;
end $$;
alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke execute on functions from public, anon, authenticated;
grant usage on schema private to anon, authenticated, service_role;

-- contas
grant select on public.usuarios to authenticated;
grant update (nome, telefone) on public.usuarios to authenticated;
create policy ler on public.usuarios for select using (id = auth.uid() or private.is_admin());
create policy editar on public.usuarios for update using (id = auth.uid()) with check (id = auth.uid());

grant select on public.configuracoes, public.funil_etapas, public.planos to anon, authenticated;
create policy ler on public.configuracoes for select using (true);
create policy ler on public.funil_etapas for select using (true);
create policy ler on public.planos for select using (true);

grant select (id, tipo, nome_publico, slug, cidade, whatsapp, descricao, status, verificado_em, criado_em) on public.vendedores to anon;
grant select on public.vendedores to authenticated;
grant update (cidade, descricao) on public.vendedores to authenticated;
create policy publico on public.vendedores for select to anon using (status = 'aprovado');
create policy logado on public.vendedores for select to authenticated
  using (status = 'aprovado' or id in (select private.meus_vendedores()) or user_id = auth.uid() or private.is_admin());
create policy editar on public.vendedores for update using (id in (select private.meus_vendedores()));

-- endereço e horário da loja são públicos; CNPJ e responsável só para a própria loja e o admin
grant select (vendedor_id, endereco, horario, fachada_path) on public.lojas to anon;
grant select on public.lojas to authenticated;
grant update (endereco, horario) on public.lojas to authenticated;
create policy publico on public.lojas for select to anon
  using (exists (select 1 from public.vendedores v where v.id = vendedor_id and v.status='aprovado'));
create policy logado on public.lojas for select to authenticated
  using (vendedor_id in (select private.meus_vendedores()) or private.is_admin());
create policy editar on public.lojas for update using (vendedor_id in (select private.meus_vendedores()));

grant select on public.vendedores_autonomos, public.membros_vendedor to authenticated;
create policy ler on public.vendedores_autonomos for select using (vendedor_id in (select private.meus_vendedores()) or private.is_admin());
create policy ler on public.membros_vendedor for select using (user_id = auth.uid() or private.is_admin());

-- anúncios
grant select on public.anuncios, public.fotos_anuncio to anon, authenticated;
create policy ler on public.anuncios for select
  using (private.anuncio_publico(anuncios) or vendedor_id in (select private.meus_vendedores()) or private.is_admin());
grant insert (vendedor_id, tipo, marca, modelo, versao, ano, km, preco, cidade, cambio, combustivel, descricao) on public.anuncios to authenticated;
grant update (tipo, marca, modelo, versao, ano, km, preco, cidade, cambio, combustivel, descricao, status) on public.anuncios to authenticated;
grant delete on public.anuncios to authenticated;
create policy criar on public.anuncios for insert with check (vendedor_id in (select private.meus_vendedores()));
create policy editar on public.anuncios for update using (vendedor_id in (select private.meus_vendedores()));
create policy apagar on public.anuncios for delete using (vendedor_id in (select private.meus_vendedores()) and status = 'rascunho');
create policy ler on public.fotos_anuncio for select using (exists (select 1 from public.anuncios a where a.id = anuncio_id));
-- fotos são gravadas só pelo servidor, depois de reprocessar a imagem
grant delete on public.fotos_anuncio to authenticated;
grant update (ordem, capa) on public.fotos_anuncio to authenticated;
create policy editar on public.fotos_anuncio for update
  using (exists (select 1 from public.anuncios a where a.id = anuncio_id and a.vendedor_id in (select private.meus_vendedores())));
create policy apagar on public.fotos_anuncio for delete
  using (exists (select 1 from public.anuncios a where a.id = anuncio_id and a.vendedor_id in (select private.meus_vendedores())));

grant select, insert, delete on public.favoritos to authenticated;
create policy meus on public.favoritos for all using (user_id = auth.uid()) with check (user_id = auth.uid());

grant select on public.leads to authenticated;
create policy ler on public.leads for select using (vendedor_id in (select private.meus_vendedores()));

grant select (id, vendedor_id, autor, nota, comentario, criado_em) on public.avaliacoes to anon, authenticated;
create policy ler on public.avaliacoes for select using (true);

grant select on public.denuncias, public.moderacao, public.referencias_preco, public.documentos_banidos to authenticated;
grant insert, update, delete on public.referencias_preco to authenticated;
create policy admin on public.denuncias for select using (private.is_admin());
create policy admin on public.moderacao for select using (private.is_admin());
create policy admin on public.documentos_banidos for select using (private.is_admin());
create policy admin on public.referencias_preco for all using (private.is_admin()) with check (private.is_admin());
grant select on public.assinaturas to authenticated;
create policy ler on public.assinaturas for select using (vendedor_id in (select private.meus_vendedores()));

-- CRM: tudo isolado por vendedor. O admin NÃO lê clientes de ninguém.
do $$ declare t text; begin
  foreach t in array array['clientes_crm','historico_etapas','interacoes','tarefas_lembretes','etiquetas',
    'cliente_etiquetas','cliente_anuncios','notificacoes','whatsapp_instancias','whatsapp_templates',
    'whatsapp_regras','whatsapp_envios','whatsapp_recebidas','auditoria_envios','auditoria_acessos'] loop
    execute format('grant select on public.%I to authenticated', t);
    execute format('create policy ler on public.%I for select using (vendedor_id in (select private.meus_vendedores()))', t);
  end loop;
  foreach t in array array['clientes_crm','interacoes','tarefas_lembretes','etiquetas','cliente_etiquetas','whatsapp_templates','whatsapp_regras'] loop
    execute format('create policy criar on public.%I for insert with check (vendedor_id in (select private.meus_vendedores()))', t);
    execute format('create policy editar on public.%I for update using (vendedor_id in (select private.meus_vendedores())) with check (vendedor_id in (select private.meus_vendedores()))', t);
    execute format('create policy apagar on public.%I for delete using (vendedor_id in (select private.meus_vendedores()))', t);
  end loop;
end $$;
grant insert (vendedor_id, nome, telefone, email, interesse, orcamento, pagamento, troca_modelo, troca_ano, troca_valor, cidade, origem, anuncio_origem_id, etapa, motivo_perda, consentimento_em, consentimento_origem, consentimento_texto, opt_out_em) on public.clientes_crm to authenticated;
grant update (nome, telefone, email, interesse, orcamento, pagamento, troca_modelo, troca_ano, troca_valor, cidade, origem, etapa, motivo_perda, consentimento_em, consentimento_origem, consentimento_texto, opt_out_em) on public.clientes_crm to authenticated;
-- exclusão de cliente só pela função apagar_cliente (guarda opt-out e auditoria)
grant insert (vendedor_id, cliente_id, tipo, resumo) on public.interacoes to authenticated;
grant insert (vendedor_id, cliente_id, titulo, tipo, vence_em, recorrencia) on public.tarefas_lembretes to authenticated;
grant update (titulo, vence_em, status) on public.tarefas_lembretes to authenticated;
grant insert, delete on public.etiquetas, public.cliente_etiquetas to authenticated;
grant insert, update, delete on public.whatsapp_templates, public.whatsapp_regras to authenticated;
grant update (limite_hora, limite_dia, intervalo_seg, hora_inicio, hora_fim, numero_lembrete) on public.whatsapp_instancias to authenticated;
create policy editar on public.whatsapp_instancias for update using (vendedor_id in (select private.meus_vendedores()));
grant update (lida_em) on public.notificacoes to authenticated;
create policy marcar on public.notificacoes for update using (vendedor_id in (select private.meus_vendedores()));
create policy admin_abuso on public.auditoria_envios for select using (private.is_admin());
grant all on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

---------------------------------------------------------------- storage
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('fotos','fotos', true, 8388608, array['image/webp']) on conflict (id) do nothing;
