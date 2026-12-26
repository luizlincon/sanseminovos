-- Varredura geral anti-hack (26/12/2026): consentimento não é forjável,
-- moderação desliga o envio, lembrete não vaza nome, alerta tem teto.

-- 1) Consentimento/opt-out só por função com origem controlada (nada de
-- retroagir ou inventar texto via PostgREST).
revoke insert (consentimento_em, consentimento_origem, consentimento_texto, opt_out_em) on public.clientes_crm from authenticated;
revoke update (consentimento_em, consentimento_origem, consentimento_texto, opt_out_em) on public.clientes_crm from authenticated;
create or replace function public.registrar_consentimento(p_cliente uuid, p_opt_out boolean default false)
returns void language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  select vendedor_id into v from public.clientes_crm where id = p_cliente;
  perform private.meu(v);
  if p_opt_out then
    update public.clientes_crm set opt_out_em = now() where id = p_cliente;
  else
    update public.clientes_crm set consentimento_em = now(), consentimento_origem = 'balcao',
      consentimento_texto = 'O cliente autorizou contato pelo WhatsApp sobre veículos (registrado no balcão).'
    where id = p_cliente;
  end if;
end $$;
revoke all on function public.registrar_consentimento(uuid, boolean) from public, anon;
grant execute on function public.registrar_consentimento(uuid, boolean) to authenticated;

-- 2) Interação de WhatsApp não é forjável pela tela/PostgREST (dispararia o robô).
create or replace function private.interacao_manual() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is not null and new.tipo in ('whatsapp_recebido','whatsapp_enviado') then
    raise exception 'Mensagem de WhatsApp só entra pelo WhatsApp';
  end if;
  return new;
end $$;
create trigger interacao_manual before insert on public.interacoes
  for each row execute function private.interacao_manual();

-- 3) Funções private não são executáveis por anon/authenticated, exceto as
-- que as policies de RLS precisam avaliar.
revoke execute on all functions in schema private from public, anon, authenticated;
grant execute on function private.meus_vendedores(), private.is_admin(), private.anuncio_publico(public.anuncios) to anon, authenticated;


create or replace function public.enfileirar_envio(
  p_cliente uuid, p_texto text default null, p_template uuid default null, p_quando timestamptz default now()
) returns uuid language plpgsql security definer set search_path = '' as $$
declare c public.clientes_crm; t public.whatsapp_templates; txt text := p_texto; eid uuid;
begin
  select * into c from public.clientes_crm where id = p_cliente;
  perform private.meu(c.vendedor_id);
  if c.opt_out_em is not null then raise exception 'Cliente pediu para não receber mensagens'; end if;
  if c.consentimento_em is null then raise exception 'Registre o consentimento do cliente antes de enviar'; end if;
  if c.consentimento_origem = 'formulario_site' and c.ultima_recebida_em is null then
    raise exception 'Telefone digitado no site só recebe mensagem depois que o próprio número responder';
  end if;
  if not exists (select 1 from public.vendedores where id = c.vendedor_id and status = 'aprovado') then
    raise exception 'Loja não aprovada não envia mensagem';
  end if;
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
    if inst.numero_lembrete is not null
       and not exists (select 1 from public.opt_outs o where o.vendedor_id = t.vendedor_id
                       and o.telefone_hash = private.hash(inst.numero_lembrete)) then
      insert into public.whatsapp_envios (vendedor_id, cliente_id, destino, telefone, texto, chave)
      values (t.vendedor_id, t.cliente_id, 'lojista', inst.numero_lembrete,
        'Lembrete: ' || to_char(t.vence_em at time zone 'America/Sao_Paulo','HH24:MI') || ' — ' || t.titulo,
        'lembrete:' || t.id || ':' || extract(epoch from t.vence_em))
      on conflict (chave) do nothing;
    end if;
    n := n + 1;
  end loop;
  return n;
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
    and (select count(*) from public.alertas x where x.user_id = b.user_id
         and x.criado_em > now() - interval '24 hours') < 20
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
      and (select count(*) from public.alertas x where x.user_id = f.user_id
           and x.criado_em > now() - interval '24 hours') < 20
    on conflict (chave) do nothing;
  end if;
  return new;
end $$;

create or replace function private.regras_anuncio() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v public.vendedores; lim int; usados int; ref numeric; pct numeric; suspeito boolean;
begin
  new.atualizado_em := now();
  if tg_op = 'UPDATE' then
    if old.vendedor_id <> new.vendedor_id then raise exception 'Anúncio não muda de dono'; end if;
    if old.status = 'removido' and new.status <> 'removido' and not private.is_admin() then
      raise exception 'Anúncio removido pela moderação';
    end if;
  end if;

  if new.status in ('ativo','pausado') and (tg_op = 'INSERT' or old.status not in ('ativo','pausado')) then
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

  -- antifraude de preço: referência do admin ou FIPE do próprio anúncio
  select valor into ref from public.referencias_preco r
    where translate(lower(trim(r.marca)), 'áàâãéèêíïóôõöúçñ', 'aaaaeeeiiiooooucn')
        = translate(lower(trim(new.marca)), 'áàâãéèêíïóôõöúçñ', 'aaaaeeeiiiooooucn')
      and translate(lower(trim(r.modelo)), 'áàâãéèêíïóôõöúçñ', 'aaaaeeeiiiooooucn')
        = translate(lower(trim(new.modelo)), 'áàâãéèêíïóôõöúçñ', 'aaaaeeeiiiooooucn')
      and r.ano=new.ano;
  select valor into pct from public.configuracoes where chave='alerta_preco_percentual';
  suspeito := (ref is not null and new.preco < ref * (1 - coalesce(pct,40)/100))
           or (new.fipe_valor is not null and new.fipe_valor > 0 and new.preco < new.fipe_valor * 0.6);
  -- só reavalia quando algo relevante muda; update de visualizações/FIPE não re-esconde
  -- anúncio liberado, e liberação explícita (admin/serviço: vendedor não tem grant
  -- em em_revisao) é respeitada.
  if tg_op = 'INSERT' then
    if suspeito then new.em_revisao := true; end if;
  elsif old.em_revisao and not new.em_revisao then
    null; -- liberação explícita da moderação
  elsif new.preco <> old.preco or new.marca <> old.marca or new.modelo <> old.modelo
     or new.ano <> old.ano or new.fipe_valor is distinct from old.fipe_valor
     or (new.status = 'ativo' and old.status = 'rascunho') then
    new.em_revisao := suspeito;
  end if;
  return new;
end $$;
