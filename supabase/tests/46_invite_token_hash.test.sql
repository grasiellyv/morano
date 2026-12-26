-- pgTAP: o banco guarda só o hash (sha256) do token de convite. Quem lê a tabela (dump, backup,
-- consulta indevida) não consegue montar um link de convite; o token em texto puro só existe
-- na resposta da criação e no link que a pessoa compartilha.
begin;
create extension if not exists pgtap with schema extensions;

select plan(9);

do $$
begin
  perform set_config('t.a', tests.create_user('a45@morano.test')::text, true);
  perform set_config('t.b', tests.create_user('b45@morano.test')::text, true);
  perform set_config('t.home', gen_random_uuid()::text, true);
  insert into public.homes (id, name, created_by) values
    (current_setting('t.home')::uuid, 'Casa A45', current_setting('t.a')::uuid);
  update public.profiles set current_home_id = current_setting('t.home')::uuid
    where id = current_setting('t.a')::uuid;
end $$;

select ok(
  not exists (select 1 from information_schema.columns
              where table_schema = 'public' and table_name = 'home_invites' and column_name = 'token'),
  'a tabela de convites não tem coluna com o token em texto puro'
);

select tests.authenticate_as(current_setting('t.a')::uuid);
select set_config('t.token', (select token from public.invite_member('b45@morano.test', 'member')), true);
select tests.clear_authentication(); reset role;

select ok(length(current_setting('t.token')) >= 64, 'o convite criado devolve o token uma vez');
select is(
  (select token_hash from public.home_invites where invited_email = 'b45@morano.test'),
  encode(sha256(convert_to(current_setting('t.token'), 'UTF8')), 'hex'),
  'o banco guarda o sha256 do token'
);
select ok(
  (select row_to_json(i)::text from public.home_invites i where invited_email = 'b45@morano.test')
    not like '%' || current_setting('t.token') || '%',
  'o token em texto puro não aparece em nenhuma coluna da linha'
);

select tests.authenticate_as(current_setting('t.b')::uuid);
select is(
  (select home_name from public.get_invite_by_token(current_setting('t.token'))), 'Casa A45',
  'a tela do convite acha o convite pelo token'
);
select is(
  (select count(*)::int from public.get_invite_by_token(
    (select token_hash from public.home_invites where invited_email = 'b45@morano.test'))), 0,
  'o hash guardado no banco não abre o convite'
);
select throws_ok(
  format('select * from public.accept_invite(%L)',
    (select token_hash from public.home_invites where invited_email = 'b45@morano.test')),
  'P0001', 'invite_not_found', 'o hash guardado no banco não aceita o convite'
);
select results_eq(
  format('select out_role::text from public.accept_invite(%L)', current_setting('t.token')),
  $q$values ('member')$q$,
  'o token de verdade aceita o convite'
);
select tests.clear_authentication(); reset role;

select is(
  (select status::text from public.home_invites where invited_email = 'b45@morano.test'), 'accepted',
  'o convite fica aceito'
);

select * from finish();
rollback;
