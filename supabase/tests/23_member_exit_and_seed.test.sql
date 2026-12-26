-- pgTAP: quem sai da casa não leva acesso junto (convites e link público) e o seed de
-- categorias não é chamável pela API.
-- A = dona · C = admin que será removida · D = admin que será rebaixada · B, E = contas de fora.
begin;
create extension if not exists pgtap with schema extensions;

select plan(12);

do $$
begin
  perform set_config('t.a', tests.create_user('a23@morano.test')::text, true);
  perform set_config('t.b', tests.create_user('b23@morano.test')::text, true);
  perform set_config('t.c', tests.create_user('c23@morano.test')::text, true);
  perform set_config('t.d', tests.create_user('d23@morano.test')::text, true);
  perform set_config('t.e', tests.create_user('e23@morano.test')::text, true);
  perform set_config('t.home', gen_random_uuid()::text, true);
  insert into public.homes (id, name, created_by) values
    (current_setting('t.home')::uuid, 'Casa A23', current_setting('t.a')::uuid);
  insert into public.home_members (home_id, user_id, role) values
    (current_setting('t.home')::uuid, current_setting('t.c')::uuid, 'admin'),
    (current_setting('t.home')::uuid, current_setting('t.d')::uuid, 'admin');
  update public.profiles set current_home_id = current_setting('t.home')::uuid
    where id in (current_setting('t.a')::uuid, current_setting('t.c')::uuid, current_setting('t.d')::uuid);
  insert into public.home_invites (home_id, token_hash, invited_email, role, invited_by) values
    (current_setting('t.home')::uuid, encode(sha256(convert_to('convite-de-c', 'UTF8')), 'hex'), 'b23@morano.test', 'admin', current_setting('t.c')::uuid),
    (current_setting('t.home')::uuid, encode(sha256(convert_to('convite-de-d', 'UTF8')), 'hex'), 'e23@morano.test', 'admin', current_setting('t.d')::uuid);
end $$;

select ok(
  not has_function_privilege('anon', 'public.seed_shopping_categories_for_home(uuid)', 'execute'),
  'anônimo não executa o seed de categorias'
);
select ok(
  not has_function_privilege('authenticated', 'public.seed_shopping_categories_for_home(uuid)', 'execute'),
  'usuário logado não executa o seed de categorias'
);
select is(
  (select count(*)::int from public.shopping_categories where home_id = current_setting('t.home')::uuid), 9,
  'casa nova continua nascendo com as 9 categorias'
);

select tests.authenticate_as(current_setting('t.c')::uuid);
insert into public.shopping_share_links (home_id) values (current_setting('t.home')::uuid);
select set_config('t.share', (select token from public.shopping_share_links), true);
select tests.clear_authentication(); reset role;

set local role anon;
select ok(
  public.get_shared_shopping_list(current_setting('t.share')) is not null,
  'o link funciona enquanto quem o criou mora na casa'
);
reset role;

select tests.authenticate_as(current_setting('t.a')::uuid);
select lives_ok(
  format('select public.remove_member(%L)', current_setting('t.c')),
  'a dona remove a admin'
);
select tests.clear_authentication(); reset role;

select is(
  (select status::text from public.home_invites where token_hash = encode(sha256(convert_to('convite-de-c', 'UTF8')), 'hex')), 'revoked',
  'remover revoga os convites pendentes da pessoa'
);
select is(
  (select count(*)::int from public.shopping_share_links where home_id = current_setting('t.home')::uuid), 0,
  'remover apaga o link público que a pessoa criou'
);

select tests.authenticate_as(current_setting('t.b')::uuid);
select throws_ok(
  $q$select * from public.accept_invite('convite-de-c')$q$, 'P0001', 'invite_already_used',
  'o convite de admin da pessoa removida não entra mais'
);
select tests.clear_authentication(); reset role;

-- Rebaixada sem sair: o convite de admin dela também deixa de valer.
update public.home_members set role = 'member'
  where home_id = current_setting('t.home')::uuid and user_id = current_setting('t.d')::uuid;
select tests.authenticate_as(current_setting('t.e')::uuid);
select throws_ok(
  $q$select * from public.accept_invite('convite-de-d')$q$, 'P0001', 'invite_expired',
  'convite de quem deixou de ser admin não entra'
);
select tests.clear_authentication(); reset role;
select is(
  (select count(*)::int from public.home_members
   where home_id = current_setting('t.home')::uuid
     and user_id in (current_setting('t.b')::uuid, current_setting('t.e')::uuid)), 0,
  'ninguém de fora entrou'
);

-- Link sem autor morador (ex.: conta excluída) não abre.
insert into public.shopping_share_links (home_id, token, created_by)
  values (current_setting('t.home')::uuid, repeat('a', 64), null);
set local role anon;
select ok(
  public.get_shared_shopping_list(repeat('a', 64)) is null,
  'link sem autor morador não abre'
);
reset role;

-- O caminho normal continua valendo.
insert into public.home_invites (home_id, token_hash, invited_email, role, invited_by) values
  (current_setting('t.home')::uuid, encode(sha256(convert_to('convite-da-dona', 'UTF8')), 'hex'), 'b23@morano.test', 'member', current_setting('t.a')::uuid);
select tests.authenticate_as(current_setting('t.b')::uuid);
select results_eq(
  $q$select out_role::text from public.accept_invite('convite-da-dona')$q$,
  $q$values ('member')$q$,
  'convite de quem continua dona funciona'
);

select * from finish();
rollback;
