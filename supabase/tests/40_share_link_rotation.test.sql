-- pgTAP: há um link público por casa e todo mundo que gerencia compras lê o token. Quem perde
-- esse acesso (saiu, foi removido, perdeu a permissão) não pode continuar com um token válido,
-- mesmo que o link tenha sido criado por outra pessoa.
-- A = dona · C = gerencia compras · D = sem permissão de compras · E = admin.
begin;
create extension if not exists pgtap with schema extensions;

select plan(8);

create function pg_temp.links() returns int language sql as
  $$ select count(*)::int from public.shopping_share_links where home_id = current_setting('t.home')::uuid $$;
create function pg_temp.new_link() returns void language sql as $$
  delete from public.shopping_share_links where home_id = current_setting('t.home')::uuid;
  insert into public.shopping_share_links (home_id, token, created_by)
    values (current_setting('t.home')::uuid, repeat('b', 64), current_setting('t.a')::uuid);
$$;

do $$
begin
  perform set_config('t.a', tests.create_user('a40@morano.test')::text, true);
  perform set_config('t.c', tests.create_user('c40@morano.test')::text, true);
  perform set_config('t.d', tests.create_user('d40@morano.test')::text, true);
  perform set_config('t.e', tests.create_user('e40@morano.test')::text, true);
  perform set_config('t.home', gen_random_uuid()::text, true);
  insert into public.homes (id, name, created_by) values
    (current_setting('t.home')::uuid, 'Casa A40', current_setting('t.a')::uuid);
  insert into public.home_members (home_id, user_id, role) values
    (current_setting('t.home')::uuid, current_setting('t.c')::uuid, 'member'),
    (current_setting('t.home')::uuid, current_setting('t.d')::uuid, 'member'),
    (current_setting('t.home')::uuid, current_setting('t.e')::uuid, 'admin');
  insert into public.home_member_permissions (home_id, user_id, can_manage_shopping) values
    (current_setting('t.home')::uuid, current_setting('t.d')::uuid, false);
  update public.profiles set current_home_id = current_setting('t.home')::uuid
    where id in (current_setting('t.a')::uuid, current_setting('t.c')::uuid,
                 current_setting('t.d')::uuid, current_setting('t.e')::uuid);
end $$;

select pg_temp.new_link();

update public.home_member_permissions set can_manage_tasks = false
  where home_id = current_setting('t.home')::uuid and user_id = current_setting('t.d')::uuid;
select is(pg_temp.links(), 1, 'mudar outra permissão de quem já não via o link não o derruba');

select tests.authenticate_as(current_setting('t.a')::uuid);
select public.set_member_permissions(current_setting('t.c')::uuid, p_can_manage_events => false);
select tests.clear_authentication(); reset role;
select is(pg_temp.links(), 1, 'mudar outra permissão de quem gerencia compras não derruba o link');

select tests.authenticate_as(current_setting('t.a')::uuid);
select public.set_member_permissions(current_setting('t.c')::uuid, p_can_manage_shopping => false);
select tests.clear_authentication(); reset role;
select is(pg_temp.links(), 0, 'tirar a permissão de compras derruba o link');

select pg_temp.new_link();
update public.home_members set role = 'member'
  where home_id = current_setting('t.home')::uuid and user_id = current_setting('t.e')::uuid;
select is(pg_temp.links(), 1, 'admin rebaixado que continua gerenciando compras não derruba o link');

update public.home_members set role = 'admin'
  where home_id = current_setting('t.home')::uuid and user_id = current_setting('t.d')::uuid;
update public.home_members set role = 'member'
  where home_id = current_setting('t.home')::uuid and user_id = current_setting('t.d')::uuid;
select is(pg_temp.links(), 0, 'admin rebaixado a membro sem permissão de compras derruba o link');

select pg_temp.new_link();
delete from public.home_members
  where home_id = current_setting('t.home')::uuid and user_id = current_setting('t.d')::uuid;
select is(pg_temp.links(), 1, 'remover quem não via o link não o derruba');

select tests.authenticate_as(current_setting('t.a')::uuid);
select public.remove_member(current_setting('t.e')::uuid);
select tests.clear_authentication(); reset role;
select is(pg_temp.links(), 0, 'remover quem via o link derruba o link criado por outra pessoa');

set local role anon;
select ok(public.get_shared_shopping_list(repeat('b', 64)) is null, 'o token antigo não abre mais');
reset role;

select * from finish();
rollback;
