-- O servidor (service_role) precisa ler e escrever nas tabelas do app.
--
-- Em produção ele estava sem nenhum privilégio de tabela (só a fila home_files_cleanup tinha grant explícito).
-- Efeito: a exclusão de conta falhava no primeiro passo (listar as casas com a chave secreta, "permission denied"
-- em home_members) e a manutenção diária das casas não conseguia ler `homes`. O banco local do Supabase já concede
-- tudo ao service_role, por isso testes e e2e não pegaram.
--
-- Sem TRUNCATE, REFERENCES e TRIGGER, na linha do SEC-OPS-05c. O service_role ignora RLS, então nada muda para
-- visitante ou usuário logado.
grant select, insert, update, delete on all tables in schema public to service_role;
grant usage, select on all sequences in schema public to service_role;

alter default privileges for role postgres in schema public
  grant select, insert, update, delete on tables to service_role;
alter default privileges for role postgres in schema public
  grant usage, select on sequences to service_role;
