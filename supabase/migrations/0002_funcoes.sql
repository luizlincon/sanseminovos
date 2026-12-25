-- Ações que mudam estado sensível passam por funções, nunca por UPDATE direto da tela.

create or replace function private.exigir_admin() returns void language plpgsql security definer set search_path = '' as $$
begin if not private.is_admin() then raise exception 'Acesso restrito'; end if; end $$;

create or replace function private.meu(p_vendedor uuid) returns void language plpgsql security definer set search_path = '' as $$
begin
  if p_vendedor is null or p_vendedor not in (select private.meus_vendedores()) then raise exception 'Acesso restrito'; end if;
end $$;

create or replace function public.criar_vendedor(
  p_tipo text, p_nome text, p_cidade text, p_whatsapp text, p_documento text,
  p_endereco text default '', p_responsavel text default '', p_horario text default ''
) returns uuid language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid(); vid uuid; doc text := private.so_digitos(p_documento); s text;
begin
  if uid is null then raise exception 'Entre na sua conta'; end if;
  if exists (select 1 from public.documentos_banidos where documento_hash = private.hash(doc)) then
    raise exception 'Cadastro não permitido para este documento';
  end if;
  s := trim(both '-' from regexp_replace(lower(translate(p_nome,
        'ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑáàâãäéèêëíìîïóòôõöúùûüçñ',
        'AAAAAEEEEIIIIOOOOOUUUUCNaaaaaeeeeiiiiooooouuuucn')), '[^a-z0-9]+', '-', 'g'))
       || '-' || substr(replace(gen_random_uuid()::text,'-',''),1,5);
  insert into public.vendedores (user_id, tipo, nome_publico, slug, cidade, whatsapp)
  values (uid, p_tipo, trim(p_nome), s, trim(p_cidade), private.tel(p_whatsapp)) returning id into vid;
  if p_tipo = 'loja' then
    if coalesce(trim(p_endereco),'') = '' or coalesce(trim(p_responsavel),'') = '' then
      raise exception 'Informe endereço e responsável';
    end if;
    insert into public.lojas (vendedor_id, cnpj, endereco, responsavel, horario)
    values (vid, doc, trim(p_endereco), trim(p_responsavel), trim(p_horario));
  else
    insert into public.vendedores_autonomos (vendedor_id, cpf) values (vid, doc);
  end if;
  insert into public.membros_vendedor values (vid, uid);
  return vid;
end $$;

create or replace function public.decidir_vendedor(p_id uuid, p_aprovar boolean, p_motivo text default '') returns void
language plpgsql security definer set search_path = '' as $$
declare v public.vendedores;
begin
  perform private.exigir_admin();
  if not p_aprovar and coalesce(trim(p_motivo),'') = '' then raise exception 'Informe o motivo'; end if;
  update public.vendedores set status = case when p_aprovar then 'aprovado' else 'recusado' end,
    motivo_status = nullif(p_motivo,''), verificado_em = case when p_aprovar then now() end
    where id = p_id and status <> 'banido' returning * into v;
  if v.id is null then raise exception 'Vendedor não encontrado'; end if;
  if p_aprovar then
    update public.vendedores_autonomos set identidade_conferida = true where vendedor_id = p_id;
    update public.usuarios set telefone = coalesce(telefone, v.whatsapp), telefone_confirmado_em = now() where id = v.user_id;
  end if;
  insert into public.moderacao (admin_id, alvo_tipo, alvo_id, decisao, motivo)
  values (auth.uid(), 'vendedor', p_id, v.status, coalesce(p_motivo,''));
end $$;

create or replace function public.banir_vendedor(p_id uuid, p_motivo text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.exigir_admin();
  if coalesce(trim(p_motivo),'') = '' then raise exception 'Informe o motivo'; end if;
  insert into public.documentos_banidos (documento_hash, motivo)
    select private.hash(cnpj), p_motivo from public.lojas where vendedor_id = p_id
    union all select private.hash(cpf), p_motivo from public.vendedores_autonomos where vendedor_id = p_id
    on conflict do nothing;
  update public.vendedores set status = 'banido', motivo_status = p_motivo where id = p_id;
  update public.anuncios set status = 'removido' where vendedor_id = p_id;
  update public.whatsapp_envios set status = 'cancelado', erro = 'vendedor banido' where vendedor_id = p_id and status = 'na_fila';
  insert into public.moderacao (admin_id, alvo_tipo, alvo_id, decisao, motivo) values (auth.uid(),'vendedor',p_id,'banido',p_motivo);
end $$;

create or replace function public.moderar_anuncio(p_id uuid, p_remover boolean, p_motivo text default '') returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.exigir_admin();
  if p_remover then
    if coalesce(trim(p_motivo),'') = '' then raise exception 'Informe o motivo'; end if;
    update public.anuncios set status = 'removido' where id = p_id;
  else
    update public.anuncios set em_revisao = false where id = p_id;
  end if;
  insert into public.moderacao (admin_id, alvo_tipo, alvo_id, decisao, motivo)
  values (auth.uid(),'anuncio',p_id, case when p_remover then 'removido' else 'liberado' end, coalesce(p_motivo,''));
end $$;

create or replace function public.resolver_denuncia(p_id uuid, p_procedente boolean, p_motivo text default '') returns void
language plpgsql security definer set search_path = '' as $$
declare a uuid;
begin
  perform private.exigir_admin();
  update public.denuncias set status = case when p_procedente then 'procedente' else 'improcedente' end
    where id = p_id returning anuncio_id into a;
  if a is null then raise exception 'Denúncia não encontrada'; end if;
  if p_procedente then update public.anuncios set status = 'removido' where id = a; end if;
  insert into public.moderacao (admin_id, alvo_tipo, alvo_id, decisao, motivo)
  values (auth.uid(),'denuncia',p_id, case when p_procedente then 'procedente' else 'improcedente' end, coalesce(p_motivo,''));
end $$;

-- Clique no WhatsApp, simulação ou test drive. Com telefone, vira cliente no CRM.
create or replace function public.registrar_lead(
  p_anuncio uuid, p_tipo text, p_chave_taxa text, p_user uuid default null,
  p_nome text default null, p_telefone text default null, p_consentimento text default null
) returns void language plpgsql security definer set search_path = '' as $$
declare a public.anuncios; tel text := private.tel(p_telefone); cid uuid; novo boolean := false;
begin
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

create or replace function public.registrar_denuncia(p_anuncio uuid, p_motivo text, p_detalhe text, p_chave_taxa text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.limitar('denuncia:' || p_chave_taxa, 5, 3600);
  insert into public.denuncias (anuncio_id, motivo, detalhe) values (p_anuncio, p_motivo, coalesce(p_detalhe,''));
end $$;

create or replace function public.contar_visualizacao(p_anuncio uuid) returns void
language sql security definer set search_path = '' as $$
  update public.anuncios set visualizacoes = visualizacoes + 1 where id = p_anuncio and status = 'ativo' $$;

create or replace function public.avaliar(p_vendedor uuid, p_nota int, p_comentario text) returns void
language plpgsql security definer set search_path = '' as $$
declare uid uuid := auth.uid();
begin
  if not exists (select 1 from public.leads where user_id = uid and vendedor_id = p_vendedor) then
    raise exception 'Só quem já entrou em contato pode avaliar';
  end if;
  if exists (select 1 from public.membros_vendedor where user_id = uid and vendedor_id = p_vendedor) then
    raise exception 'Você não pode avaliar o próprio perfil';
  end if;
  insert into public.avaliacoes (vendedor_id, user_id, autor, nota, comentario)
  select p_vendedor, uid, coalesce(nullif(split_part(nome,' ',1),''),'Comprador'), p_nota, coalesce(p_comentario,'')
  from public.usuarios where id = uid
  on conflict (vendedor_id, user_id) do update set nota = excluded.nota, comentario = excluded.comentario;
end $$;

create or replace function public.registrar_acesso(p_cliente uuid, p_acao text) returns void
language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  select vendedor_id into v from public.clientes_crm where id = p_cliente;
  perform private.meu(v);
  insert into public.auditoria_acessos (vendedor_id, user_id, cliente_id, acao) values (v, auth.uid(), p_cliente, left(p_acao,40));
end $$;

-- Direito do titular (LGPD): apaga os dados e guarda só o hash de quem pediu para não receber.
create or replace function public.apagar_cliente(p_cliente uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  select vendedor_id into v from public.clientes_crm where id = p_cliente;
  perform private.meu(v);
  update public.whatsapp_envios set texto = '[apagado]', telefone = null,
    status = case when status = 'na_fila' then 'cancelado' else status end where cliente_id = p_cliente;
  insert into public.auditoria_acessos (vendedor_id, user_id, cliente_id, acao) values (v, auth.uid(), p_cliente, 'apagou');
  delete from public.clientes_crm where id = p_cliente;
end $$;

---------------------------------------------------------------- tarefas
create or replace function private.regras_tarefa() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.vence_em <> old.vence_em then new.lembrete_enviado_em := null; end if;
  if new.status = 'concluida' and old.status = 'aberta' and new.recorrencia <> '' then
    insert into public.tarefas_lembretes (vendedor_id, cliente_id, titulo, tipo, vence_em, recorrencia)
    values (new.vendedor_id, new.cliente_id, new.titulo, new.tipo,
      new.vence_em + case new.recorrencia when 'diaria' then interval '1 day' when 'semanal' then interval '7 days' else interval '1 month' end,
      new.recorrencia);
  end if;
  return new;
end $$;
create trigger regras_tarefa before update on public.tarefas_lembretes for each row execute function private.regras_tarefa();

create or replace function public.processar_lembretes() returns int
language plpgsql security definer set search_path = '' as $$
declare t record; n int := 0; msg text; inst public.whatsapp_instancias;
begin
  for t in
    update public.tarefas_lembretes set lembrete_enviado_em = now()
    where status = 'aberta' and vence_em <= now() and lembrete_enviado_em is null
    returning *
  loop
    select to_char(t.vence_em at time zone 'America/Sao_Paulo','HH24:MI') || ' — ' || t.titulo || ' (' || c.nome || ')'
      into msg from public.clientes_crm c where c.id = t.cliente_id;
    insert into public.notificacoes (vendedor_id, cliente_id, texto, chave)
      values (t.vendedor_id, t.cliente_id, msg, 'tarefa:' || t.id || ':' || extract(epoch from t.vence_em))
      on conflict (chave) do nothing;
    select * into inst from public.whatsapp_instancias where vendedor_id = t.vendedor_id;
    if inst.numero_lembrete is not null then
      insert into public.whatsapp_envios (vendedor_id, cliente_id, destino, telefone, texto, chave)
      values (t.vendedor_id, t.cliente_id, 'lojista', inst.numero_lembrete, 'Lembrete: ' || msg,
        'lembrete:' || t.id || ':' || extract(epoch from t.vence_em))
      on conflict (chave) do nothing;
    end if;
    n := n + 1;
  end loop;
  return n;
end $$;

---------------------------------------------------------------- fila de envio
create or replace function private.render(p_texto text, p_cliente uuid) returns text
language sql stable security definer set search_path = '' as $$
  select replace(replace(replace(p_texto,
    '{nome}', split_part(c.nome,' ',1)),
    '{veiculo}', coalesce(nullif(c.interesse,''), a.marca||' '||a.modelo, 'veículo')),
    '{loja}', v.nome_publico)
  from public.clientes_crm c join public.vendedores v on v.id = c.vendedor_id
  left join public.anuncios a on a.id = c.anuncio_origem_id where c.id = p_cliente $$;

create or replace function private.na_janela(p_inicio int, p_fim int, p_agora timestamptz) returns boolean
language sql stable as $$
  select extract(isodow from p_agora at time zone 'America/Sao_Paulo') < 7
     and extract(hour from p_agora at time zone 'America/Sao_Paulo') >= p_inicio
     and extract(hour from p_agora at time zone 'America/Sao_Paulo') < p_fim $$;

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
  if exists (select 1 from public.whatsapp_envios where cliente_id = c.id and destino = 'cliente' and status in ('na_fila','enviando')) then
    raise exception 'Já existe uma mensagem na fila para este cliente';
  end if;
  insert into public.whatsapp_envios (vendedor_id, cliente_id, destino, telefone, template_id, texto, agendado_para, aprovado_por)
  values (c.vendedor_id, c.id, 'cliente', c.telefone, p_template, private.render(txt, c.id), p_quando, auth.uid())
  returning id into eid;
  insert into public.auditoria_envios (envio_id, vendedor_id, cliente_id, aprovado_por, template_id, consentimento_em, resultado)
  values (eid, c.vendedor_id, c.id, auth.uid(), p_template, c.consentimento_em, 'aprovado e enfileirado');
  return eid;
end $$;

create or replace function public.cancelar_envio(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  select vendedor_id into v from public.whatsapp_envios where id = p_id;
  perform private.meu(v);
  update public.whatsapp_envios set status = 'cancelado' where id = p_id and status = 'na_fila';
end $$;

create or replace function public.retomar_instancia(p_vendedor uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.meu(p_vendedor);
  update public.whatsapp_instancias set pausado_em = null, erros_seguidos = 0, ultimo_erro = null where vendedor_id = p_vendedor;
end $$;

-- Gatilhos configurados pelo lojista. Cada silêncio/etapa/visita gera no máximo um envio (chave única).
create or replace function public.aplicar_regras(p_agora timestamptz default now()) returns int
language plpgsql security definer set search_path = '' as $$
declare r record; n int := 0; eid uuid;
begin
  for r in
    select g.id regra_id, g.gatilho, t.id template_id, t.texto, c.id cliente_id, c.vendedor_id, c.telefone, c.consentimento_em,
      case g.gatilho
        when 'sem_resposta' then 'sr:'||g.id||':'||c.id||':'||coalesce(extract(epoch from c.ultima_recebida_em)::text,'0')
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

-- O worker só recebe o que pode ser enviado agora. No máximo um por instância por chamada.
create or replace function public.reservar_envios(p_agora timestamptz default now())
returns table (id uuid, nome_instancia text, telefone text, texto text)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
declare i public.whatsapp_instancias; e public.whatsapp_envios; c public.clientes_crm; motivo text;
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
               and (x.destino = 'lojista' or private.na_janela(i.hora_inicio, i.hora_fim, p_agora))
             order by (x.destino = 'lojista') desc, x.agendado_para for update skip locked loop
      motivo := null;
      if e.destino = 'cliente' then
        select * into c from public.clientes_crm k where k.id = e.cliente_id;
        if c.id is null then motivo := 'cliente apagado';
        elsif c.opt_out_em is not null then motivo := 'opt-out';
        elsif c.consentimento_em is null then motivo := 'sem consentimento';
        elsif e.regra_id is null and e.aprovado_por is null then motivo := 'sem aprovação nem regra';
        elsif e.regra_id is not null and c.ultima_recebida_em > e.criado_em then motivo := 'cliente respondeu';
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

create or replace function public.concluir_envio(p_id uuid, p_ok boolean, p_erro text default null, p_incerto boolean default false) returns void
language plpgsql security definer set search_path = '' as $$
declare e public.whatsapp_envios; consent timestamptz; seguidos int;
begin
  select * into e from public.whatsapp_envios where id = p_id and status = 'enviando' for update;
  if e.id is null then return; end if;
  select consentimento_em into consent from public.clientes_crm where id = e.cliente_id;
  if p_ok then
    update public.whatsapp_envios set status = 'enviado', enviado_em = now(), erro = null where id = p_id;
    update public.whatsapp_instancias set erros_seguidos = 0, ultimo_erro = null where vendedor_id = e.vendedor_id;
    if e.destino = 'cliente' and e.cliente_id is not null then
      update public.clientes_crm set ultima_enviada_em = now() where id = e.cliente_id;
      insert into public.interacoes (vendedor_id, cliente_id, tipo, resumo, autor)
      values (e.vendedor_id, e.cliente_id, 'whatsapp_enviado', left(e.texto,2000), e.aprovado_por);
    end if;
  else
    update public.whatsapp_envios set
      status = case when e.tentativas < 3 and not p_incerto then 'na_fila' else 'erro' end,
      erro = left(p_erro, 300),
      agendado_para = now() + make_interval(mins => 5 * (4 ^ (e.tentativas - 1))::int)
      where id = p_id;
    update public.whatsapp_instancias set erros_seguidos = erros_seguidos + 1, ultimo_erro = left(p_erro,300)
      where vendedor_id = e.vendedor_id returning erros_seguidos into seguidos;
    if seguidos >= 5 then
      update public.whatsapp_instancias set pausado_em = now() where vendedor_id = e.vendedor_id and pausado_em is null;
      insert into public.notificacoes (vendedor_id, texto, chave)
      values (e.vendedor_id, 'Envios pausados após erros seguidos. Confira a conexão do WhatsApp.',
        'pausa:' || e.vendedor_id || ':' || current_date) on conflict (chave) do nothing;
    end if;
  end if;
  insert into public.auditoria_envios (envio_id, vendedor_id, cliente_id, aprovado_por, regra_id, template_id, consentimento_em, resultado)
  values (e.id, e.vendedor_id, e.cliente_id, e.aprovado_por, e.regra_id, e.template_id, consent,
    case when p_ok then 'enviado' else 'erro: ' || left(coalesce(p_erro,''),200) end);
end $$;

---------------------------------------------------------------- webhook
create or replace function public.receber_mensagem(
  p_instancia text, p_mensagem_id text, p_telefone text, p_nome text, p_texto text, p_de_mim boolean default false
) returns boolean language plpgsql security definer set search_path = '' as $$
declare i public.whatsapp_instancias; tel text := private.tel(p_telefone); c public.clientes_crm; a public.anuncios;
  rid uuid; novo boolean := false; txt text := left(coalesce(p_texto,''), 2000);
begin
  select * into i from public.whatsapp_instancias where nome_instancia = p_instancia;
  if i.id is null or tel is null or length(tel) not between 10 and 15 then return false; end if;
  if i.numero_lembrete is not null and private.chave_tel(tel) = private.chave_tel(i.numero_lembrete) then return false; end if;
  insert into public.whatsapp_recebidas (instancia_id, vendedor_id, mensagem_id, remetente, mensagem)
  values (i.id, i.vendedor_id, p_mensagem_id, tel, txt)
  on conflict (instancia_id, mensagem_id) do nothing returning id into rid;
  if rid is null then return false; end if;

  -- o WhatsApp às vezes entrega o número sem o nono dígito: compara DDD + 8 finais
  select * into c from public.clientes_crm k where k.vendedor_id = i.vendedor_id
    and private.chave_tel(k.telefone) = private.chave_tel(tel)
    order by (k.telefone = tel) desc limit 1;

  if p_de_mim then
    -- eco do que o sistema acabou de enviar já está na linha do tempo
    if c.id is not null and not exists (select 1 from public.interacoes x where x.cliente_id = c.id and x.tipo = 'whatsapp_enviado'
         and x.resumo = txt and x.criado_em > now() - interval '5 minutes')
       and not exists (select 1 from public.whatsapp_envios q where q.cliente_id = c.id and q.status = 'enviando' and q.texto = txt) then
      update public.clientes_crm set ultima_enviada_em = now() where id = c.id;
      insert into public.interacoes (vendedor_id, cliente_id, tipo, resumo, autor)
      values (i.vendedor_id, c.id, 'whatsapp_enviado', txt, null);
    end if;
    update public.whatsapp_recebidas set cliente_id = c.id,
      mensagem = case when c.id is null then null else mensagem end,
      remetente = case when c.id is null then null else remetente end where id = rid;
    return true;
  end if;

  select * into a from public.anuncios x where x.vendedor_id = i.vendedor_id
    and x.codigo = upper(substring(txt from '(?i)c[óo]d\.?\s*([0-9a-f]{8})'));

  if c.id is null then
    insert into public.clientes_crm (vendedor_id, nome, telefone, origem, etapa, anuncio_origem_id, interesse)
    values (i.vendedor_id, left(coalesce(nullif(trim(p_nome),''), 'Contato ' || right(tel,4)),120), tel,
      case when a.id is null then 'whatsapp' else 'marketplace' end, 'conversando', a.id,
      coalesce(a.marca||' '||a.modelo||' '||a.ano, ''))
    on conflict (vendedor_id, telefone) do nothing;
    select * into c from public.clientes_crm k where k.vendedor_id = i.vendedor_id and k.telefone = tel;
    novo := true;
  end if;
  update public.clientes_crm set ultima_recebida_em = now() where id = c.id;
  if a.id is not null then
    insert into public.cliente_anuncios values (i.vendedor_id, c.id, a.id, case when novo then 'origem' else 'perguntou' end)
      on conflict do nothing;
  end if;
  insert into public.interacoes (vendedor_id, cliente_id, tipo, resumo, autor)
  values (i.vendedor_id, c.id, 'whatsapp_recebido', txt, null);
  if lower(trim(both ' .!' from txt)) in ('sair','parar','pare','stop','cancelar','descadastrar')
     or txt ~* '(n[ãa]o (quero|me) .{0,20}(mensagens?|mande)|parem? de (me )?(mandar|enviar))' then
    update public.clientes_crm set opt_out_em = now() where id = c.id;
    insert into public.notificacoes (vendedor_id, cliente_id, texto) values (i.vendedor_id, c.id, c.nome || ' pediu para não receber mensagens');
  else
    insert into public.notificacoes (vendedor_id, cliente_id, texto) values (i.vendedor_id, c.id, 'Mensagem de ' || c.nome);
  end if;
  update public.whatsapp_recebidas set cliente_id = c.id where id = rid;
  return true;
end $$;

---------------------------------------------------------------- quem pode chamar o quê
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function
  public.criar_vendedor(text,text,text,text,text,text,text,text), public.decidir_vendedor(uuid,boolean,text),
  public.banir_vendedor(uuid,text), public.moderar_anuncio(uuid,boolean,text), public.resolver_denuncia(uuid,boolean,text),
  public.avaliar(uuid,int,text), public.registrar_acesso(uuid,text), public.apagar_cliente(uuid),
  public.enfileirar_envio(uuid,text,uuid,timestamptz), public.cancelar_envio(uuid), public.retomar_instancia(uuid)
  to authenticated;
grant execute on all functions in schema public to service_role;
