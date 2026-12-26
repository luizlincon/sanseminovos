-- Visita ao veículo em loja oficial: pedido, confirmação, lembretes dos dois lados e cancelamento.
create table public.visitas (
  id uuid primary key default gen_random_uuid(),
  anuncio_id uuid references public.anuncios on delete set null,
  vendedor_id uuid not null references public.vendedores on delete cascade,
  comprador_id uuid not null references public.usuarios on delete cascade,
  cliente_id uuid references public.clientes_crm on delete cascade,
  conversa_id uuid references public.conversas on delete set null,
  tarefa_id uuid references public.tarefas_lembretes on delete set null,
  -- fotografia do momento, para a tela continuar fazendo sentido se o anúncio mudar
  veiculo text not null,
  loja text not null,
  endereco text not null default '',
  comprador_nome text not null,
  quando timestamptz not null,
  status text not null default 'pendente' check (status in ('pendente','confirmada','recusada','cancelada','expirada')),
  cancelada_por text check (cancelada_por in ('comprador','loja')),
  motivo text not null default '' check (length(motivo) <= 200),
  aviso24_em timestamptz,
  aviso2_em timestamptz,
  criado_em timestamptz not null default now()
);
create index on public.visitas (vendedor_id, quando);
create index on public.visitas (comprador_id, quando);
create unique index uma_visita_ativa on public.visitas (comprador_id, anuncio_id) where status in ('pendente','confirmada');

alter table public.visitas enable row level security;
revoke all on public.visitas from anon, authenticated;
grant select on public.visitas to authenticated;
grant all on public.visitas to service_role;
create policy ler on public.visitas for select
  using (comprador_id = auth.uid() or vendedor_id in (select private.meus_vendedores()));

create or replace function private.quando_br(p timestamptz) returns text language sql stable as $$
  select to_char(p at time zone 'America/Sao_Paulo', 'DD/MM/YYYY "às" HH24:MI') $$;

create or replace function private.conferir_horario(p_anuncio uuid, p_quando timestamptz, p_ignorar uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare l timestamp := p_quando at time zone 'America/Sao_Paulo';
begin
  if p_quando is null or p_quando < now() + interval '2 hours' then raise exception 'Escolha um horário com pelo menos 2 horas de antecedência'; end if;
  if p_quando > now() + interval '30 days' then raise exception 'Agende para os próximos 30 dias'; end if;
  if extract(isodow from l) = 7 then raise exception 'Visitas de segunda a sábado'; end if;
  if l::time < time '08:00' or l::time > time '18:00' or extract(minute from l) not in (0, 30) or extract(second from l) <> 0 then
    raise exception 'Escolha um horário entre 8h e 18h, de meia em meia hora';
  end if;
  -- duas pessoas pedindo o mesmo carro ao mesmo tempo: uma espera a outra
  perform pg_advisory_xact_lock(hashtextextended('visita:' || p_anuncio, 0));
  if exists (select 1 from public.visitas where anuncio_id = p_anuncio and status in ('pendente','confirmada')
               and id is distinct from p_ignorar and abs(extract(epoch from quando - p_quando)) < 3600) then
    raise exception 'Esse horário já está reservado para este veículo. Escolha outro';
  end if;
end $$;

-- mensagem no chat em nome de um dos lados (os avisos chegam como "Nova" para o outro)
create or replace function private.falar(p_conversa uuid, p_de_loja boolean, p_texto text, p_auto boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_conversa is null then return; end if;
  insert into public.mensagens (conversa_id, de_vendedor, automatica, texto) values (p_conversa, p_de_loja, p_auto, left(p_texto, 1000));
  update public.conversas set ultima_em = now(), ultima_de_vendedor = p_de_loja,
    lida_vendedor_em = case when p_de_loja then now() else lida_vendedor_em end,
    lida_comprador_em = case when p_de_loja then lida_comprador_em else now() end
    where id = p_conversa;
end $$;

-- WhatsApp só com loja conectada, consentimento e sem pedido de saída
create or replace function private.zap_visita(p_visita public.visitas, p_chave text, p_quando timestamptz, p_texto text) returns void
language plpgsql security definer set search_path = '' as $$
declare eid uuid; consent timestamptz;
begin
  insert into public.whatsapp_envios (vendedor_id, cliente_id, destino, telefone, texto, agendado_para, aprovado_por, chave)
  select p_visita.vendedor_id, c.id, 'cliente', c.telefone, p_texto || E'\n\nResponda SAIR para não receber mais mensagens.', p_quando,
    coalesce(auth.uid(), p_visita.comprador_id), 'visita:' || p_visita.id || ':' || p_chave || ':' || extract(epoch from p_visita.quando)
  from public.clientes_crm c
  where c.id = p_visita.cliente_id and c.consentimento_em is not null and c.opt_out_em is null
    and exists (select 1 from public.whatsapp_instancias i where i.vendedor_id = p_visita.vendedor_id)
  on conflict (chave) do nothing returning id into eid;
  if eid is not null then
    select consentimento_em into consent from public.clientes_crm where id = p_visita.cliente_id;
    insert into public.auditoria_envios (envio_id, vendedor_id, cliente_id, aprovado_por, consentimento_em, resultado)
    values (eid, p_visita.vendedor_id, p_visita.cliente_id, coalesce(auth.uid(), p_visita.comprador_id), consent, 'enfileirado: aviso de visita');
  end if;
end $$;

create or replace function private.calar_zap(p_visita uuid) returns void language sql security definer set search_path = '' as $$
  update public.whatsapp_envios set status = 'cancelado', erro = 'visita alterada'
  where chave like 'visita:' || p_visita || ':%' and status = 'na_fila' $$;

create or replace function public.agendar_visita(
  p_anuncio uuid, p_quando timestamptz, p_telefone text default null, p_consentiu boolean default false, p_obs text default ''
) returns uuid language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); a public.anuncios; v public.vendedores; conv public.conversas; carro text; txt text; tid uuid; vid uuid; cid uuid;
begin
  if uid is null then raise exception 'Entre na sua conta'; end if;
  select * into a from public.anuncios where id = p_anuncio;
  if a.id is null or not private.anuncio_publico(a) then raise exception 'Anúncio indisponível'; end if;
  select * into v from public.vendedores where id = a.vendedor_id;
  if v.tipo <> 'loja' or v.status <> 'aprovado' then raise exception 'O agendamento é só para lojas oficiais'; end if;
  if exists (select 1 from public.membros_vendedor where user_id = uid and vendedor_id = v.id) then raise exception 'Este anúncio é seu'; end if;
  if exists (select 1 from public.visitas where comprador_id = uid and anuncio_id = a.id and status in ('pendente','confirmada') and quando > now()) then
    raise exception 'Você já tem uma visita marcada para este veículo';
  end if;
  if (select count(*) from public.visitas where comprador_id = uid and status in ('pendente','confirmada') and quando > now()) >= 3 then
    raise exception 'Você já tem 3 visitas marcadas. Cancele uma para agendar outra';
  end if;
  perform private.limitar('visita:' || uid, 6, 3600);
  perform private.conferir_horario(a.id, p_quando);
  update public.visitas set status = 'expirada' where comprador_id = uid and anuncio_id = a.id and status in ('pendente','confirmada') and quando <= now();

  carro := a.marca || ' ' || a.modelo || ' ' || a.ano;
  txt := 'Quero visitar o ' || carro || ' em ' || private.quando_br(p_quando) || '.'
    || case when trim(coalesce(p_obs,'')) <> '' then ' ' || left(trim(p_obs), 300) else '' end;
  -- reaproveita o chat: cria conversa, cliente no CRM e avisa a loja
  cid := public.iniciar_conversa(p_anuncio, txt, p_telefone, p_consentiu);
  select * into conv from public.conversas where id = cid;
  if p_consentiu then
    update public.clientes_crm set consentimento_em = now(), consentimento_origem = 'formulario_site',
      consentimento_texto = 'Aceito que o vendedor entre em contato comigo pelo WhatsApp sobre este veículo.'
      where id = conv.cliente_id and consentimento_em is null and opt_out_em is null
        and private.chave_tel(telefone) = private.chave_tel(private.tel(p_telefone));
  end if;

  insert into public.tarefas_lembretes (vendedor_id, cliente_id, titulo, tipo, vence_em)
  values (v.id, conv.cliente_id, left('Visita a confirmar ' || private.quando_br(p_quando) || ': ' || carro, 160), 'visita', now())
  returning id into tid;
  insert into public.visitas (anuncio_id, vendedor_id, comprador_id, cliente_id, conversa_id, tarefa_id, veiculo, loja, endereco, comprador_nome, quando)
  select a.id, v.id, uid, conv.cliente_id, conv.id, tid, carro, v.nome_publico, coalesce(l.endereco,''), conv.comprador_nome, p_quando
  from (select 1) x left join public.lojas l on l.vendedor_id = v.id
  returning id into vid;
  insert into public.notificacoes (vendedor_id, cliente_id, texto)
    values (v.id, conv.cliente_id, 'Pedido de visita: ' || conv.comprador_nome || ', ' || carro || ', ' || private.quando_br(p_quando) || '. Confirme em Visitas.');
  return vid;
end $$;

create or replace function public.responder_visita(p_id uuid, p_acao text, p_motivo text default '') returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); x public.visitas; da_loja boolean; porque text := left(trim(coalesce(p_motivo,'')), 200); quando_txt text;
begin
  select * into x from public.visitas where id = p_id for update;
  da_loja := coalesce(x.vendedor_id in (select private.meus_vendedores()), false);
  if x.id is null or (not da_loja and x.comprador_id is distinct from uid) then raise exception 'Acesso restrito'; end if;
  if x.status not in ('pendente','confirmada') or x.quando <= now() then raise exception 'Essa visita já foi encerrada'; end if;
  quando_txt := private.quando_br(x.quando);

  if p_acao = 'confirmar' then
    if not da_loja or x.status <> 'pendente' then raise exception 'Só a loja confirma um pedido pendente'; end if;
    -- marcada em cima da hora não precisa do lembrete de véspera
    update public.visitas set status = 'confirmada',
      aviso24_em = case when quando - now() <= interval '24 hours' then now() end,
      aviso2_em = case when quando - now() <= interval '2 hours' then now() end
      where id = x.id;
    update public.tarefas_lembretes set titulo = left('Visita ' || quando_txt || ': ' || x.veiculo, 160),
      vence_em = greatest(x.quando - interval '2 hours', now()) where id = x.tarefa_id;
    perform private.falar(x.conversa_id, true, 'Visita confirmada: ' || quando_txt || '.' || case when x.endereco <> '' then ' Endereço: ' || x.endereco || '.' else '' end);
    perform private.zap_visita(x, 'ok', now(), 'Visita confirmada na ' || x.loja || ': ' || x.veiculo || ', ' || quando_txt || '. ' || x.endereco);
    if x.quando - now() > interval '25 hours' then
      perform private.zap_visita(x, '24h', x.quando - interval '24 hours', 'Lembrete: amanhã você visita o ' || x.veiculo || ' na ' || x.loja || ', ' || quando_txt || '.');
    end if;
    if x.quando - now() > interval '3 hours' then
      perform private.zap_visita(x, '2h', x.quando - interval '2 hours', 'Sua visita é hoje: ' || x.veiculo || ' na ' || x.loja || ', ' || quando_txt || '.');
    end if;
    return;
  end if;

  if p_acao = 'recusar' then
    if not da_loja or x.status <> 'pendente' then raise exception 'Só a loja recusa um pedido pendente'; end if;
  elsif p_acao <> 'cancelar' then
    raise exception 'Ação inválida';
  end if;
  update public.visitas set status = case when p_acao = 'recusar' then 'recusada' else 'cancelada' end,
    cancelada_por = case when da_loja then 'loja' else 'comprador' end, motivo = porque where id = x.id;
  update public.tarefas_lembretes set status = 'cancelada' where id = x.tarefa_id and status = 'aberta';
  perform private.calar_zap(x.id);
  quando_txt := case when p_acao = 'recusar' then 'Não vou conseguir receber você em ' || quando_txt
                     else 'Visita de ' || quando_txt || ' cancelada' end
    || case when porque <> '' then '. Motivo: ' || porque else '' end || '.';
  perform private.falar(x.conversa_id, da_loja, quando_txt);
  if da_loja then
    perform private.zap_visita(x, 'fim', now(), x.loja || ': ' || quando_txt || ' Fale com a gente para remarcar.');
  else
    insert into public.notificacoes (vendedor_id, cliente_id, texto)
      values (x.vendedor_id, x.cliente_id, x.comprador_nome || ' cancelou a visita de ' || private.quando_br(x.quando) || ' (' || x.veiculo || ')');
  end if;
end $$;

create or replace function public.remarcar_visita(p_id uuid, p_quando timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
declare x public.visitas;
begin
  select * into x from public.visitas where id = p_id and comprador_id = auth.uid() for update;
  if x.id is null then raise exception 'Acesso restrito'; end if;
  if x.status not in ('pendente','confirmada') or x.quando <= now() or x.anuncio_id is null then raise exception 'Essa visita já foi encerrada'; end if;
  if not exists (select 1 from public.anuncios a where a.id = x.anuncio_id and private.anuncio_publico(a)) then raise exception 'Anúncio indisponível'; end if;
  perform private.limitar('visita:' || auth.uid(), 6, 3600);
  perform private.conferir_horario(x.anuncio_id, p_quando, x.id);
  perform private.calar_zap(x.id);
  update public.visitas set quando = p_quando, status = 'pendente', aviso24_em = null, aviso2_em = null where id = x.id;
  update public.tarefas_lembretes set titulo = left('Visita a confirmar ' || private.quando_br(p_quando) || ': ' || x.veiculo, 160),
    vence_em = now(), status = 'aberta' where id = x.tarefa_id;
  perform private.falar(x.conversa_id, false, 'Preciso remarcar a visita para ' || private.quando_br(p_quando) || '.');
  insert into public.notificacoes (vendedor_id, cliente_id, texto)
    values (x.vendedor_id, x.cliente_id, x.comprador_nome || ' pediu para remarcar: ' || private.quando_br(p_quando) || ' (' || x.veiculo || ')');
end $$;

-- Chamada pelo agendador: lembretes dos dois lados e pedidos que venceram sem resposta.
create or replace function public.lembrar_visitas() returns int language plpgsql security definer set search_path = '' as $$
declare x public.visitas; n int := 0;
begin
  for x in update public.visitas set status = 'expirada' where status = 'pendente' and quando <= now() returning * loop
    update public.tarefas_lembretes set status = 'cancelada' where id = x.tarefa_id and status = 'aberta';
    perform private.falar(x.conversa_id, true, 'O pedido de visita de ' || private.quando_br(x.quando) || ' venceu sem confirmação. Vamos marcar outro horário?', true);
  end loop;
  for x in update public.visitas set aviso24_em = coalesce(aviso24_em, now()),
      aviso2_em = case when quando <= now() + interval '2 hours' then now() end
    where status = 'confirmada' and quando > now()
      and ((aviso24_em is null and quando <= now() + interval '24 hours') or (aviso2_em is null and quando <= now() + interval '2 hours'))
    returning * loop
    perform private.falar(x.conversa_id, true, 'Lembrete: sua visita para ver o ' || x.veiculo || ' é em ' || private.quando_br(x.quando) || '.', true);
    insert into public.notificacoes (vendedor_id, cliente_id, texto)
      values (x.vendedor_id, x.cliente_id, 'Lembrete de visita: ' || x.comprador_nome || ', ' || private.quando_br(x.quando) || ' (' || x.veiculo || ')');
    n := n + 1;
  end loop;
  -- mensagem que não saiu antes do horário não faz mais sentido
  update public.whatsapp_envios e set status = 'cancelado', erro = 'horário da visita passou'
    from public.visitas v where e.status = 'na_fila' and e.chave like 'visita:' || v.id || ':%' and v.quando <= now();
  return n;
end $$;

revoke execute on function public.agendar_visita(uuid,timestamptz,text,boolean,text), public.responder_visita(uuid,text,text),
  public.remarcar_visita(uuid,timestamptz), public.lembrar_visitas() from public, anon, authenticated;
grant execute on function public.agendar_visita(uuid,timestamptz,text,boolean,text), public.responder_visita(uuid,text,text),
  public.remarcar_visita(uuid,timestamptz) to authenticated;
grant execute on function public.lembrar_visitas() to service_role;
