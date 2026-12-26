-- "citroen" acha "Citroën"; "aguas" acha "Águas Claras".
alter table public.anuncios add column busca text generated always as (
  lower(translate(marca || ' ' || modelo || ' ' || versao || ' ' || cidade,
    'ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÇÑáàâãäéèêëíìîïóòôõöúùûüçñ',
    'AAAAAEEEEIIIIOOOOOUUUUCNaaaaaeeeeiiiiooooouuuucn'))) stored;
