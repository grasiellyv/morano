-- Complemento de 20261226000000: o service_role já recebia TRUNCATE, REFERENCES e TRIGGER pelos privilégios padrão
-- do Supabase. Nada no app usa isso, e TRUNCATE não passa por RLS (SEC-OPS-05c). Fica só com o que o servidor usa.
revoke truncate, references, trigger on all tables in schema public from service_role;
alter default privileges for role postgres in schema public
  revoke truncate, references, trigger on tables from service_role;
