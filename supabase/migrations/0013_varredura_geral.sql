-- Varredura geral antibug (26/12/2026): correções P1 sem mudar regra de negócio.


create or replace function private.slug_reservado(p text) returns boolean language sql immutable set search_path = '' as $$
  select p = any (array['admin','alertas','anuncio','anuncios','api','auth','comparar','confirmar-email','conta-bloqueada','entrar','sair','cadastro','favoritos',
    'financiamento','loja','lojas','mensagens','painel','privacidade','procuro','redefinir-senha','termos','ajuda','suporte','visitas',
    'contato','sobre','blog','sanseminovos','www']) $$;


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
  perform 1 from public.anuncios where id = old.anuncio_id for update;
  if exists (select 1 from public.anuncios a where a.id = old.anuncio_id and a.status in ('ativo','pausado'))
     and (select count(*) from public.fotos_anuncio where anuncio_id = old.anuncio_id)
         <= (select valor from public.configuracoes where chave='min_fotos') then
    raise exception 'Anúncio publicado não pode ficar abaixo do mínimo de fotos';
  end if;
  return old;
end $$;

create or replace function public.registrar_lead(
  p_anuncio uuid, p_tipo text, p_chave_taxa text, p_user uuid default null,
  p_nome text default null, p_telefone text default null, p_consentimento text default null
) returns void language plpgsql security definer set search_path = '' as $$
declare a public.anuncios; tel text := private.tel(p_telefone); cid uuid; novo boolean := false;
begin
  -- clique duplo/repetido no mesmo anúncio não vira lead novo (janela de 10 min)
  if exists (select 1 from public.leads l where l.anuncio_id = p_anuncio and l.tipo = p_tipo
             and l.criado_em > now() - interval '10 minutes'
             and ((p_user is not null and l.user_id = p_user)
               or (tel is not null and l.cliente_id in (select id from public.clientes_crm where telefone = tel)))) then
    return;
  end if;
  perform private.limitar('lead:' || p_chave_taxa, 10, 600);
  select * into a from public.anuncios where id = p_anuncio;
  if a.id is null or not private.anuncio_publico(a) then raise exception 'Anúncio indisponível'; end if;
  if tel is not null and length(tel) in (12,13) and coalesce(trim(p_nome),'') <> '' then
    perform private.limitar('leadtel:' || private.hash(tel), 5, 3600);
    select id into cid from public.clientes_crm where vendedor_id = a.vendedor_id and telefone = tel;
    if cid is null then
      insert into public.clientes_crm (vendedor_id, nome, telefone, interesse, origem, anuncio_origem_id,
        consentimento_em, consentimento_origem, consentimento_texto)
      values (a.vendedor_id, left(trim(p_nome),120), tel, a.marca||' '||a.modelo||' '||a.ano, 'marketplace', a.id,
        case when p_consentimento is not null then now() end,
        case when p_consentimento is not null then 'formulario_site' end, p_consentimento)
      on conflict (vendedor_id, telefone) do nothing returning id into cid;
      novo := cid is not null;
      if cid is null then select id into cid from public.clientes_crm where vendedor_id = a.vendedor_id and telefone = tel; end if;
    end if;
    -- formulário público nunca altera consentimento nem dados de cliente que já existe
    insert into public.cliente_anuncios values (a.vendedor_id, cid, a.id, case when novo then 'origem' else 'perguntou' end)
      on conflict do nothing;
    insert into public.interacoes (vendedor_id, cliente_id, tipo, resumo, autor)
      values (a.vendedor_id, cid, 'lead', p_tipo || ': ' || a.marca||' '||a.modelo||' '||a.ano, null);
    insert into public.notificacoes (vendedor_id, cliente_id, texto)
      values (a.vendedor_id, cid, 'Novo interesse em ' || a.marca||' '||a.modelo||': ' || left(trim(p_nome),60));
  end if;
  insert into public.leads (vendedor_id, anuncio_id, user_id, tipo, cliente_id)
  values (a.vendedor_id, a.id, p_user, p_tipo, cid);
end $$;

create or replace function public.aplicar_regras(p_agora timestamptz default now()) returns int
language plpgsql security definer set search_path = '' as $$
declare r record; n int := 0; eid uuid;
begin
  for r in
    select g.id regra_id, g.gatilho, t.id template_id, t.texto, c.id cliente_id, c.vendedor_id, c.telefone, c.consentimento_em,
      case g.gatilho
        when 'sem_resposta' then 'sr:'||g.id||':'||c.id||':'||coalesce(extract(epoch from c.ultima_enviada_em)::text,'0')
        when 'financiamento_retorno' then 'fin:'||g.id||':'||c.id||':'||extract(epoch from c.etapa_desde)
        else 'td:'||g.id||':'||tf.id end chave
    from public.whatsapp_regras g
    join public.whatsapp_templates t on t.id = g.template_id and t.ativo and t.aprovado_em is not null
    join public.whatsapp_instancias i on i.vendedor_id = g.vendedor_id and i.status = 'conectado' and i.pausado_em is null
    join public.vendedores v on v.id = g.vendedor_id and v.status = 'aprovado'
    join public.clientes_crm c on c.vendedor_id = g.vendedor_id
    left join public.tarefas_lembretes tf on g.gatilho = 'testdrive_vespera' and tf.cliente_id = c.id
      and tf.tipo = 'visita' and tf.status = 'aberta'
      and (tf.vence_em at time zone 'America/Sao_Paulo')::date = (p_agora at time zone 'America/Sao_Paulo')::date + 1
    where g.ativa and c.opt_out_em is null and c.consentimento_em is not null
      -- telefone digitado no site só vale para automação depois que o próprio número responder
      and (c.consentimento_origem <> 'formulario_site' or c.ultima_recebida_em is not null)
      and private.na_janela(i.hora_inicio, i.hora_fim, p_agora)
      and case g.gatilho
        when 'sem_resposta' then c.etapa = 'conversando' and c.ultima_enviada_em <= p_agora - make_interval(days => g.dias)
          and coalesce(c.ultima_recebida_em, '-infinity') < c.ultima_enviada_em
        when 'financiamento_retorno' then c.etapa = 'financiamento' and c.etapa_desde <= p_agora - make_interval(days => g.dias)
        else tf.id is not null end
  loop
    eid := null;
    insert into public.whatsapp_envios (vendedor_id, cliente_id, destino, telefone, template_id, regra_id, texto, agendado_para, chave)
    values (r.vendedor_id, r.cliente_id, 'cliente', r.telefone, r.template_id, r.regra_id,
      private.render(r.texto, r.cliente_id) || E'\n\nResponda SAIR para não receber mais mensagens.', p_agora, r.chave)
    on conflict (chave) do nothing returning id into eid;
    if eid is not null then
      n := n + 1;
      insert into public.auditoria_envios (envio_id, vendedor_id, cliente_id, regra_id, template_id, consentimento_em, resultado)
      values (eid, r.vendedor_id, r.cliente_id, r.regra_id, r.template_id, r.consentimento_em, 'enfileirado por regra ' || r.gatilho);
    end if;
  end loop;
  return n;
end $$;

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
  values (a.id, v.id, uid, coalesce(nullif(split_part(u.nome,' ',1),''),'Comprador'), cid,
          case when v.saudacao_chat = '' then now() end)
  on conflict (comprador_id, anuncio_id) do nothing returning id into conv;
  if conv is null then
    select id into conv from public.conversas where comprador_id = uid and anuncio_id = a.id;
    perform public.enviar_chat(conv, txt);
    return conv;
  end if;
  update public.clientes_crm set ultima_recebida_em = now() where id = cid;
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
  if c.cliente_id is not null then
    update public.clientes_crm set
      ultima_enviada_em = case when vendedor then now() else ultima_enviada_em end,
      ultima_recebida_em = case when vendedor then ultima_recebida_em else now() end
    where id = c.cliente_id;
  end if;
end $$;

create or replace function public.marcar_lida(p_conversa uuid) returns void
language sql security definer set search_path = '' as $$
  update public.conversas set
    lida_vendedor_em = case when vendedor_id in (select private.meus_vendedores()) then least(now(), ultima_em) else lida_vendedor_em end,
    lida_comprador_em = case when comprador_id = auth.uid() then least(now(), ultima_em) else lida_comprador_em end
  where id = p_conversa and (comprador_id = auth.uid() or vendedor_id in (select private.meus_vendedores())) $$;


create or replace function private.atender() returns trigger language plpgsql security definer set search_path = '' as $$
declare r record; eid uuid;
begin
  -- anota a forma de pagamento que a pessoa contou, sem sobrescrever o que o vendedor já registrou
  update public.clientes_crm set pagamento = case
      when new.resumo ~* '(tenho|dou|aceita|com|na) (um |o |meu )?[^.]{0,30}troca' then 'troca'
      when new.resumo ~* 'financi' then 'financiado'
      when new.resumo ~* '(à|a) vista' then 'avista' end
    where id = new.cliente_id and pagamento = ''
      and new.resumo !~* '(não|nao|sem) [^.]{0,20}(troca|financi|(à|a) vista)'
      and new.resumo ~* '(troca|financi|(à|a) vista)';

  select g.id regra_id, t.id template_id, t.texto, c.telefone, c.consentimento_em into r
    from public.whatsapp_regras g
    join public.whatsapp_templates t on t.id = g.template_id and t.ativo and t.aprovado_em is not null
    join public.whatsapp_instancias i on i.vendedor_id = g.vendedor_id and i.status = 'conectado' and i.pausado_em is null
    join public.vendedores v on v.id = g.vendedor_id and v.status = 'aprovado'
    join public.clientes_crm c on c.id = new.cliente_id and c.opt_out_em is null and c.etapa not in ('fechado','perdido')
    where g.vendedor_id = new.vendedor_id and g.gatilho = 'primeira_resposta' and g.ativa
      and lower(trim(both ' .!' from new.resumo)) not in ('sair','parar','pare','stop','cancelar','descadastrar')
      -- se alguém já está conversando, o robô não se mete
      and not exists (select 1 from public.interacoes x where x.cliente_id = c.id and x.tipo = 'whatsapp_enviado' and x.criado_em > now() - interval '24 hours')
      -- primeira resposta é por episódio: quem já conversou na semana não recebe boas-vindas de novo
      and not exists (select 1 from public.interacoes x where x.cliente_id = c.id and x.tipo = 'whatsapp_recebido'
                      and x.id <> new.id and x.criado_em > now() - interval '7 days');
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

create or replace function private.falar(p_conversa uuid, p_de_loja boolean, p_texto text, p_auto boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_conversa is null then return; end if;
  insert into public.mensagens (conversa_id, de_vendedor, automatica, texto) values (p_conversa, p_de_loja, p_auto, left(p_texto, 1000));
  update public.conversas set ultima_em = now(), ultima_de_vendedor = p_de_loja,
    lida_vendedor_em = case when p_de_loja and not p_auto then now() else lida_vendedor_em end,
    lida_comprador_em = case when not p_de_loja and not p_auto then now() else lida_comprador_em end
    where id = p_conversa;
end $$;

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
  on conflict (chave) do update set status = 'na_fila', agendado_para = excluded.agendado_para, erro = null
    where public.whatsapp_envios.status = 'cancelado'
  returning id into eid;
  if eid is not null then
    select consentimento_em into consent from public.clientes_crm where id = p_visita.cliente_id;
    insert into public.auditoria_envios (envio_id, vendedor_id, cliente_id, aprovado_por, consentimento_em, resultado)
    values (eid, p_visita.vendedor_id, p_visita.cliente_id, coalesce(auth.uid(), p_visita.comprador_id), consent, 'enfileirado: aviso de visita');
  end if;
end $$;
