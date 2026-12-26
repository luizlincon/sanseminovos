-- 1) Loja em site.com/nomedaloja
create or replace function private.slug_reservado(p text) returns boolean language sql immutable set search_path = '' as $$
  select p = any (array['admin','anuncio','anuncios','api','auth','comparar','conta-bloqueada','entrar','sair','cadastro','favoritos',
    'financiamento','loja','lojas','mensagens','painel','privacidade','procuro','redefinir-senha','termos','ajuda','suporte',
    'contato','sobre','blog','sanseminovos','www']) $$;

create or replace function private.slug_de_loja() returns trigger language plpgsql security definer set search_path = '' as $$
declare base text; s text; n int := 1;
begin
  if tg_op = 'UPDATE' then
    if new.slug <> old.slug and private.slug_reservado(new.slug) then raise exception 'Esse endereço é reservado pelo site'; end if;
    return new;
  end if;
  base := left(regexp_replace(lower(translate(new.nome_publico,
    'ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑáàâãäéèêëíìîïóòôõöúùûüçñ',
    'AAAAAEEEEIIIIOOOOOUUUUCNaaaaaeeeeiiiiooooouuuucn')), '[^a-z0-9]+', '', 'g'), 30);
  if length(base) < 3 then base := 'loja' || base; end if;
  s := base;
  while private.slug_reservado(s) or exists (select 1 from public.vendedores v where v.slug = s) loop
    n := n + 1; s := base || n;
  end loop;
  new.slug := s;
  return new;
end $$;
create trigger slug_de_loja before insert or update of slug on public.vendedores for each row execute function private.slug_de_loja();

-- 2) Rastreio anônimo de visitas, cliques e tempo
create table public.eventos (
  id bigint generated always as identity primary key,
  vendedor_id uuid not null references public.vendedores on delete cascade,
  anuncio_id uuid references public.anuncios on delete cascade,
  tipo text not null check (tipo in ('visita','loja','foto','whatsapp','compartilhar')),
  visitante text not null check (length(visitante) between 8 and 64),
  segundos int not null default 0 check (segundos between 0 and 1800),
  criado_em timestamptz not null default now()
);
create index on public.eventos (vendedor_id, criado_em);
create index on public.eventos (anuncio_id, visitante, tipo, criado_em);
alter table public.eventos enable row level security;
revoke all on public.eventos from anon, authenticated;
grant select on public.eventos to authenticated;
create policy ler on public.eventos for select using (vendedor_id in (select private.meus_vendedores()));
grant all on public.eventos to service_role;
grant usage, select on all sequences in schema public to service_role;

create or replace function public.registrar_evento(
  p_tipo text, p_visitante text, p_chave_taxa text, p_anuncio uuid default null, p_slug text default null,
  p_segundos int default 0, p_user uuid default null
) returns void language plpgsql security definer set search_path = '' as $$
declare v uuid; a public.anuncios;
begin
  perform private.limitar('evento:' || p_chave_taxa, 600, 3600);
  if p_anuncio is not null then
    select * into a from public.anuncios where id = p_anuncio;
    if a.id is null or not private.anuncio_publico(a) then return; end if;
    v := a.vendedor_id;
  else
    select id into v from public.vendedores where slug = p_slug and status = 'aprovado';
  end if;
  if v is null then return; end if;
  -- o dono olhando o próprio anúncio não conta
  if p_user is not null and exists (select 1 from public.membros_vendedor m where m.vendedor_id = v and m.user_id = p_user) then return; end if;
  if p_tipo = 'tempo' then
    update public.eventos set segundos = greatest(segundos, least(greatest(p_segundos, 0), 1800))
     where id = (select e.id from public.eventos e where e.anuncio_id = p_anuncio and e.visitante = p_visitante
                   and e.tipo = 'visita' and e.criado_em > now() - interval '2 hours' order by e.criado_em desc limit 1);
    return;
  end if;
  if (p_tipo in ('visita','loja') and exists (select 1 from public.eventos e where e.vendedor_id = v and e.anuncio_id is not distinct from p_anuncio
        and e.visitante = p_visitante and e.tipo = p_tipo and e.criado_em > now() - interval '30 minutes'))
     or (p_tipo = 'foto' and (select count(*) from public.eventos e where e.anuncio_id = p_anuncio and e.visitante = p_visitante
        and e.tipo = 'foto' and e.criado_em > now() - interval '1 day') >= 40) then
    return;
  end if;
  insert into public.eventos (vendedor_id, anuncio_id, tipo, visitante) values (v, p_anuncio, p_tipo, p_visitante);
  if p_tipo = 'visita' then update public.anuncios set visualizacoes = visualizacoes + 1 where id = p_anuncio; end if;
end $$;

create or replace function public.desempenho(p_vendedor uuid, p_dias int default 30) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare desde timestamptz; dias int := least(greatest(p_dias, 1), 90); hoje date := (now() at time zone 'America/Sao_Paulo')::date;
begin
  if p_vendedor not in (select private.meus_vendedores()) then raise exception 'Sem acesso'; end if;
  desde := (hoje - (dias - 1))::timestamp at time zone 'America/Sao_Paulo';
  return (
    with e as (select * from public.eventos where vendedor_id = p_vendedor and criado_em >= desde),
    l as (select * from public.leads where vendedor_id = p_vendedor and criado_em >= desde),
    c as (select * from public.conversas where vendedor_id = p_vendedor and criado_em >= desde)
    select jsonb_build_object(
      'totais', jsonb_build_object(
        'visitas', (select count(*) from e where tipo = 'visita'),
        'pessoas', (select count(distinct visitante) from e),
        'fotos', (select count(*) from e where tipo = 'foto'),
        'whatsapp', (select count(*) from e where tipo = 'whatsapp'),
        'compartilhar', (select count(*) from e where tipo = 'compartilhar'),
        'loja', (select count(*) from e where tipo = 'loja'),
        'tempo', (select coalesce(round(avg(segundos)), 0) from e where tipo = 'visita' and segundos > 0),
        'chat', (select count(*) from c),
        'contatos', (select count(distinct k) from (select cliente_id k from l where cliente_id is not null union all select cliente_id from c where cliente_id is not null) x)),
      'dias', (select jsonb_agg(jsonb_build_object('dia', d::date, 'visitas',
                 (select count(*) from e where tipo = 'visita' and (criado_em at time zone 'America/Sao_Paulo')::date = d::date)) order by d)
               from generate_series(hoje - (dias - 1), hoje, interval '1 day') d),
      'anuncios', (select coalesce(jsonb_agg(x order by x.visitas desc, x.nome), '[]') from (
          select a.id, a.marca || ' ' || a.modelo || ' ' || a.ano as nome, a.status, a.preco, a.fipe_valor,
            length(a.descricao) as descricao,
            (select count(*) from public.fotos_anuncio f where f.anuncio_id = a.id) as total_fotos,
            (select count(*) from e where e.anuncio_id = a.id and tipo = 'visita') as visitas,
            (select count(distinct visitante) from e where e.anuncio_id = a.id) as pessoas,
            (select count(*) from e where e.anuncio_id = a.id and tipo = 'foto') as fotos,
            (select count(*) from e where e.anuncio_id = a.id and tipo = 'whatsapp') as whatsapp,
            (select coalesce(round(avg(segundos)), 0) from e where e.anuncio_id = a.id and tipo = 'visita' and segundos > 0) as tempo,
            (select count(*) from l where l.anuncio_id = a.id and cliente_id is not null) + (select count(*) from c where c.anuncio_id = a.id) as contatos
          from public.anuncios a where a.vendedor_id = p_vendedor and a.status in ('ativo','pausado','vendido')) x)));
end $$;

-- 3) Atendimento automático (SDR): responde quem chamou primeiro
alter table public.whatsapp_regras drop constraint whatsapp_regras_gatilho_check;
alter table public.whatsapp_regras add constraint whatsapp_regras_gatilho_check
  check (gatilho in ('sem_resposta','financiamento_retorno','testdrive_vespera','primeira_resposta'));

create or replace function private.resposta_automatica(p_regra uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.whatsapp_regras g where g.id = p_regra and g.gatilho = 'primeira_resposta') $$;

create or replace function private.atender() returns trigger language plpgsql security definer set search_path = '' as $$
declare r record; eid uuid;
begin
  -- anota a forma de pagamento que a pessoa contou, sem sobrescrever o que o vendedor já registrou
  update public.clientes_crm set pagamento = case
      when new.resumo ~* 'troca' then 'troca'
      when new.resumo ~* 'financi' then 'financiado'
      when new.resumo ~* '(à|a) vista' then 'avista' end
    where id = new.cliente_id and pagamento = '' and new.resumo ~* '(troca|financi|(à|a) vista)';

  select g.id regra_id, t.id template_id, t.texto, c.telefone, c.consentimento_em into r
    from public.whatsapp_regras g
    join public.whatsapp_templates t on t.id = g.template_id and t.ativo and t.aprovado_em is not null
    join public.whatsapp_instancias i on i.vendedor_id = g.vendedor_id and i.status = 'conectado' and i.pausado_em is null
    join public.vendedores v on v.id = g.vendedor_id and v.status = 'aprovado'
    join public.clientes_crm c on c.id = new.cliente_id and c.opt_out_em is null
    where g.vendedor_id = new.vendedor_id and g.gatilho = 'primeira_resposta' and g.ativa
      and lower(trim(both ' .!' from new.resumo)) not in ('sair','parar','pare','stop','cancelar','descadastrar')
      -- se alguém já está conversando, o robô não se mete
      and not exists (select 1 from public.interacoes x where x.cliente_id = c.id and x.tipo = 'whatsapp_enviado' and x.criado_em > now() - interval '24 hours');
  if r.regra_id is null then return null; end if;
  insert into public.whatsapp_envios (vendedor_id, cliente_id, destino, telefone, template_id, regra_id, texto, chave)
  values (new.vendedor_id, new.cliente_id, 'cliente', r.telefone, r.template_id, r.regra_id,
    private.render(r.texto, new.cliente_id) || E'\n\nResponda SAIR para não receber mais mensagens.',
    'pr:' || r.regra_id || ':' || new.cliente_id || ':' || (now() at time zone 'America/Sao_Paulo')::date)
  on conflict (chave) do nothing returning id into eid;
  if eid is not null then
    insert into public.auditoria_envios (envio_id, vendedor_id, cliente_id, regra_id, template_id, consentimento_em, resultado)
    values (eid, new.vendedor_id, new.cliente_id, r.regra_id, r.template_id, r.consentimento_em, 'enfileirado: resposta a quem chamou');
  end if;
  return null;
end $$;
create trigger atender after insert on public.interacoes for each row when (new.tipo = 'whatsapp_recebido') execute function private.atender();

create or replace function public.reservar_envios(p_agora timestamptz default now())
returns table (id uuid, nome_instancia text, telefone text, texto text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare i public.whatsapp_instancias; e public.whatsapp_envios; c public.clientes_crm; motivo text; auto boolean;
begin
  -- envio interrompido no meio: não reenvia, para nunca duplicar mensagem
  update public.whatsapp_envios set status = 'erro', erro = 'Sem confirmação de envio; confira a conversa'
    where status = 'enviando' and reservado_em < p_agora - interval '5 minutes';

  update public.whatsapp_envios set status = 'cancelado', erro = 'lembrete vencido'
    where destino = 'lojista' and status = 'na_fila' and criado_em < p_agora - interval '2 hours';

  for i in select * from public.whatsapp_instancias w
           where w.status = 'conectado' and w.pausado_em is null for update skip locked loop
    if (select count(*) from public.whatsapp_envios x where x.vendedor_id = i.vendedor_id
          and x.reservado_em > p_agora - interval '1 hour') >= i.limite_hora then continue; end if;
    if (select count(*) from public.whatsapp_envios x where x.vendedor_id = i.vendedor_id
          and x.reservado_em > p_agora - interval '1 day') >= i.limite_dia then continue; end if;
    if exists (select 1 from public.whatsapp_envios x where x.vendedor_id = i.vendedor_id
          and x.reservado_em > p_agora - make_interval(secs => i.intervalo_seg)) then continue; end if;

    for e in select * from public.whatsapp_envios x
             where x.vendedor_id = i.vendedor_id and x.status = 'na_fila' and x.agendado_para <= p_agora
               and (x.destino = 'lojista' or private.na_janela(i.hora_inicio, i.hora_fim, p_agora) or private.resposta_automatica(x.regra_id))
             order by (x.destino = 'lojista') desc, x.agendado_para for update skip locked loop
      motivo := null;
      auto := private.resposta_automatica(e.regra_id);
      if e.destino = 'cliente' then
        select * into c from public.clientes_crm k where k.id = e.cliente_id;
        if c.id is null then motivo := 'cliente apagado';
        elsif c.opt_out_em is not null then motivo := 'opt-out';
        elsif c.consentimento_em is null and not (auto and coalesce(c.ultima_recebida_em > p_agora - interval '24 hours', false)) then motivo := 'sem consentimento';
        elsif e.regra_id is null and e.aprovado_por is null then motivo := 'sem aprovação nem regra';
        elsif e.regra_id is not null and not auto and c.ultima_recebida_em > e.criado_em then motivo := 'cliente respondeu';
        end if;
      end if;
      if motivo is not null then
        update public.whatsapp_envios set status = 'cancelado', erro = motivo where public.whatsapp_envios.id = e.id;
        insert into public.auditoria_envios (envio_id, vendedor_id, cliente_id, aprovado_por, regra_id, template_id, resultado)
        values (e.id, e.vendedor_id, e.cliente_id, e.aprovado_por, e.regra_id, e.template_id, 'bloqueado: ' || motivo);
        continue;
      end if;
      update public.whatsapp_envios set status = 'enviando', reservado_em = p_agora, tentativas = tentativas + 1
        where public.whatsapp_envios.id = e.id;
      id := e.id; nome_instancia := i.nome_instancia; telefone := e.telefone; texto := e.texto;
      return next;
      exit;
    end loop;
  end loop;
end $$;

revoke execute on function public.registrar_evento(text,text,text,uuid,text,int,uuid), public.desempenho(uuid,int) from public, anon, authenticated;
grant execute on function public.registrar_evento(text,text,text,uuid,text,int,uuid) to service_role;
grant execute on function public.desempenho(uuid,int) to authenticated;

-- 4) Lembrete com mensagem automática ao cliente na data marcada
create or replace function public.enfileirar_envio(
  p_cliente uuid, p_texto text default null, p_template uuid default null, p_quando timestamptz default now()
) returns uuid language plpgsql security definer set search_path = '' as $$
declare c public.clientes_crm; t public.whatsapp_templates; txt text := p_texto; eid uuid;
begin
  select * into c from public.clientes_crm where id = p_cliente;
  perform private.meu(c.vendedor_id);
  if c.opt_out_em is not null then raise exception 'Cliente pediu para não receber mensagens'; end if;
  if c.consentimento_em is null then raise exception 'Registre o consentimento do cliente antes de enviar'; end if;
  if not exists (select 1 from public.whatsapp_instancias where vendedor_id = c.vendedor_id) then
    raise exception 'Conecte o WhatsApp primeiro';
  end if;
  if p_template is not null then
    select * into t from public.whatsapp_templates where id = p_template and vendedor_id = c.vendedor_id;
    if t.id is null or not t.ativo or t.aprovado_em is null then raise exception 'Modelo de mensagem não aprovado'; end if;
    txt := t.texto;
  end if;
  if coalesce(trim(txt),'') = '' or length(txt) > 1000 then raise exception 'Mensagem vazia ou longa demais'; end if;
  if (select count(*) from public.whatsapp_envios where vendedor_id = c.vendedor_id and status = 'na_fila') >= 100 then
    raise exception 'Fila cheia: aguarde os envios pendentes';
  end if;
  if exists (select 1 from public.whatsapp_envios where cliente_id = c.id and destino = 'cliente' and status in ('na_fila','enviando')
               and abs(extract(epoch from agendado_para - p_quando)) < 3600) then
    raise exception 'Já existe uma mensagem na fila para este cliente';
  end if;
  insert into public.whatsapp_envios (vendedor_id, cliente_id, destino, telefone, template_id, texto, agendado_para, aprovado_por)
  values (c.vendedor_id, c.id, 'cliente', c.telefone, p_template, private.render(txt, c.id), p_quando, auth.uid())
  returning id into eid;
  insert into public.auditoria_envios (envio_id, vendedor_id, cliente_id, aprovado_por, template_id, consentimento_em, resultado)
  values (eid, c.vendedor_id, c.id, auth.uid(), p_template, c.consentimento_em, 'aprovado e enfileirado');
  return eid;
end $$;

alter table public.whatsapp_envios add column tarefa_id uuid references public.tarefas_lembretes on delete set null;

create or replace function public.agendar_mensagem(p_cliente uuid, p_titulo text, p_quando timestamptz, p_texto text) returns void
language plpgsql security definer set search_path = '' as $$
declare v uuid; tid uuid; eid uuid;
begin
  select vendedor_id into v from public.clientes_crm where id = p_cliente;
  perform private.meu(v);
  if p_quando <= now() then raise exception 'Escolha uma data no futuro para o envio automático'; end if;
  insert into public.tarefas_lembretes (vendedor_id, cliente_id, titulo, tipo, vence_em, recorrencia)
    values (v, p_cliente, p_titulo, 'ligar', p_quando, '') returning id into tid;
  eid := public.enfileirar_envio(p_cliente, p_texto, null, p_quando);
  update public.whatsapp_envios set tarefa_id = tid where id = eid;
end $$;
revoke execute on function public.agendar_mensagem(uuid,text,timestamptz,text) from public, anon;
grant execute on function public.agendar_mensagem(uuid,text,timestamptz,text) to authenticated;

-- concluiu ou cancelou o lembrete: a mensagem não sai. Adiou: a mensagem vai junto.
create or replace function private.envio_do_lembrete() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.status <> 'aberta' then
    update public.whatsapp_envios set status = 'cancelado', erro = 'lembrete encerrado' where tarefa_id = new.id and status = 'na_fila';
  elsif new.vence_em <> old.vence_em then
    update public.whatsapp_envios set agendado_para = new.vence_em where tarefa_id = new.id and status = 'na_fila';
  end if;
  return null;
end $$;
create trigger envio_do_lembrete after update on public.tarefas_lembretes for each row execute function private.envio_do_lembrete();
