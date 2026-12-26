-- Conferência de segurança depois das migrações (somente leitura).
\pset pager off
\pset footer off
\echo '== migracoes aplicadas'
select string_agg(version, ' ' order by version) as versoes from supabase_migrations.schema_migrations;
\echo '== tabelas publicas SEM RLS (esperado: vazio)'
select relname from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity order by 1;
\echo '== tabelas novas: politicas e permissoes de anon/authenticated'
select c.relname as tabela,
  (select count(*) from pg_policy p where p.polrelid = c.oid) as politicas,
  concat_ws(' ', case when has_table_privilege('anon', c.oid, 'select') then 'ler' end, case when has_table_privilege('anon', c.oid, 'insert') then 'inserir' end,
    case when has_table_privilege('anon', c.oid, 'update') then 'alterar' end, case when has_table_privilege('anon', c.oid, 'delete') then 'apagar' end) as anon,
  concat_ws(' ', case when has_table_privilege('authenticated', c.oid, 'select') then 'ler' end, case when has_table_privilege('authenticated', c.oid, 'insert') then 'inserir' end,
    case when has_table_privilege('authenticated', c.oid, 'update') then 'alterar' end, case when has_table_privilege('authenticated', c.oid, 'delete') then 'apagar' end) as logado
from pg_class c where c.relnamespace = 'public'::regnamespace and c.relname in ('historico_precos','buscas_salvas','alertas','push_assinaturas','ta_bonito') order by 1;
\echo '== consentimento nao gravavel direto (esperado: f f)'
select has_column_privilege('authenticated', 'public.clientes_crm', 'consentimento_em', 'update') as alterar,
       has_column_privilege('authenticated', 'public.clientes_crm', 'consentimento_em', 'insert') as inserir;
\echo '== funcoes com privilegio elevado que visitante sem conta pode chamar'
select coalesce(string_agg(proname, ' ' order by proname), '(nenhuma)') as funcoes from pg_proc
where pronamespace = 'public'::regnamespace and prosecdef and has_function_privilege('anon', oid, 'execute');
\echo '== funcoes internas executaveis por visitante'
select coalesce(string_agg(proname, ' ' order by proname), '(nenhuma)') as funcoes from pg_proc
where pronamespace = 'private'::regnamespace and has_function_privilege('anon', oid, 'execute');
