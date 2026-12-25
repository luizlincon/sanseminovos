-- Ficha técnica (informada pelo vendedor) e referência FIPE (gravada só pelo servidor).
alter table public.anuncios
  add column ficha jsonb not null default '{}' check (jsonb_typeof(ficha) = 'object' and length(ficha::text) <= 2000),
  add column fipe_codigo text,
  add column fipe_modelo text,
  add column fipe_valor numeric(12,2),
  add column fipe_mes text;
grant insert (ficha), update (ficha) on public.anuncios to authenticated;

-- trocou o veículo, a referência antiga deixa de valer
create or replace function private.limpar_fipe() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (new.tipo, new.marca, new.modelo, new.versao, new.ano) is distinct from (old.tipo, old.marca, old.modelo, old.versao, old.ano) then
    new.fipe_codigo := null; new.fipe_modelo := null; new.fipe_valor := null; new.fipe_mes := null;
  end if;
  return new;
end $$;
create trigger limpar_fipe before update on public.anuncios for each row execute function private.limpar_fipe();
