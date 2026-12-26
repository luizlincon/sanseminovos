-- Varredura de lógica (26/12/2026): antifraude usa a FIPE e sai da revisão ao corrigir,
-- opt-out de alerta cancela push da fila, visita ganha desfecho compareceu/faltou.

-- 1) Desligar alerta cancela o push que já estava na fila (antes falhava em silêncio:
--    o grant só permitia update de lida_em). A policy "marcar" já limita às próprias linhas.
grant update (push_enviado_em) on public.alertas to authenticated;

-- 2) Preço irreal: referência do admin OU FIPE consultada mandam para revisão;
--    corrigiu o preço para a faixa segura, sai da revisão sem esperar o admin.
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
    where lower(r.marca)=lower(new.marca) and lower(r.modelo)=lower(new.modelo) and r.ano=new.ano;
  select valor into pct from public.configuracoes where chave='alerta_preco_percentual';
  suspeito := (ref is not null and new.preco < ref * (1 - coalesce(pct,40)/100))
           or (new.fipe_valor is not null and new.fipe_valor > 0 and new.preco < new.fipe_valor * 0.6);
  if suspeito then
    new.em_revisao := true;
  elsif tg_op = 'UPDATE' and old.em_revisao and new.preco <> old.preco then
    -- corrigiu o preço para fora da faixa suspeita: volta a aparecer
    new.em_revisao := false;
  end if;
  return new;
end $$;

-- 3) Visita com desfecho: fonte da métrica "compareceu" e do no-show no cérebro.
alter table public.visitas drop constraint if exists visitas_status_check;
alter table public.visitas add constraint visitas_status_check
  check (status in ('pendente','confirmada','recusada','cancelada','expirada','compareceu','faltou'));

create or replace function public.registrar_desfecho_visita(p_id uuid, p_desfecho text)
returns void language plpgsql security definer set search_path = '' as $$
declare v public.visitas;
begin
  if p_desfecho not in ('compareceu','faltou') then raise exception 'Desfecho inválido'; end if;
  select * into v from public.visitas where id = p_id for update;
  if v.id is null or v.vendedor_id not in (select private.meus_vendedores()) then
    raise exception 'Visita não encontrada';
  end if;
  if v.status <> 'confirmada' or v.quando > now() then
    raise exception 'Só visita confirmada que já passou tem desfecho';
  end if;
  update public.visitas set status = p_desfecho where id = p_id;
  if v.tarefa_id is not null then
    update public.tarefas_lembretes set status = 'concluida' where id = v.tarefa_id and status = 'aberta';
  end if;
  if v.cliente_id is not null then
    insert into public.interacoes (vendedor_id, cliente_id, tipo, resumo, autor)
    values (v.vendedor_id, v.cliente_id, 'visita',
      case when p_desfecho = 'compareceu' then 'Compareceu à visita: ' else 'Faltou à visita: ' end || v.veiculo, auth.uid());
  end if;
end $$;
revoke all on function public.registrar_desfecho_visita(uuid, text) from public, anon;
grant execute on function public.registrar_desfecho_visita(uuid, text) to authenticated;
