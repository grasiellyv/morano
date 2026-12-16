-- pgTAP: sair (ou ser removido) da casa ativa leva a pessoa para outra casa dela, se houver.
-- U mora em A (dela), B e C (de outras pessoas).
begin;
create extension if not exists pgtap with schema extensions;

select plan(5);

do $$
begin
  perform set_config('t.u', tests.create_user('u17@morano.test')::text, true);
  perform set_config('t.b', tests.create_user('b17@morano.test')::text, true);
  perform set_config('t.c', tests.create_user('c17@morano.test')::text, true);
  perform set_config('t.home_a', gen_random_uuid()::text, true);
  perform set_config('t.home_b', gen_random_uuid()::text, true);
  perform set_config('t.home_c', gen_random_uuid()::text, true);

  insert into public.homes (id, name, created_by) values
    (current_setting('t.home_a')::uuid, 'Casa A17', current_setting('t.u')::uuid),
    (current_setting('t.home_b')::uuid, 'Casa B17', current_setting('t.b')::uuid),
    (current_setting('t.home_c')::uuid, 'Casa C17', current_setting('t.c')::uuid);
  insert into public.home_members (home_id, user_id, role, created_at) values
    (current_setting('t.home_b')::uuid, current_setting('t.u')::uuid, 'member', now() + interval '1 minute'),
    (current_setting('t.home_c')::uuid, current_setting('t.u')::uuid, 'member', now() + interval '2 minutes');
  update public.profiles set current_home_id = current_setting('t.home_b')::uuid
   where id = current_setting('t.u')::uuid;
end $$;

delete from public.home_members
 where home_id = current_setting('t.home_c')::uuid and user_id = current_setting('t.u')::uuid;
select is(
  (select current_home_id from public.profiles where id = current_setting('t.u')::uuid),
  current_setting('t.home_b')::uuid,
  'sair de uma casa que não é a ativa não muda a ativa'
);

delete from public.home_members
 where home_id = current_setting('t.home_b')::uuid and user_id = current_setting('t.u')::uuid;
select is(
  (select current_home_id from public.profiles where id = current_setting('t.u')::uuid),
  current_setting('t.home_a')::uuid,
  'ser removido da casa ativa leva para a outra casa da pessoa'
);

-- A casa ativa é excluída inteira (o FK zera e o cascade apaga a associação).
insert into public.home_members (home_id, user_id, role)
values (current_setting('t.home_c')::uuid, current_setting('t.u')::uuid, 'member');
update public.profiles set current_home_id = current_setting('t.home_c')::uuid
 where id = current_setting('t.u')::uuid;
delete from public.homes where id = current_setting('t.home_c')::uuid;
select is(
  (select current_home_id from public.profiles where id = current_setting('t.u')::uuid),
  current_setting('t.home_a')::uuid,
  'excluir a casa ativa leva para a outra casa da pessoa'
);

delete from public.home_members
 where home_id = current_setting('t.home_a')::uuid and user_id = current_setting('t.u')::uuid;
select is(
  (select current_home_id from public.profiles where id = current_setting('t.u')::uuid),
  null,
  'sair da última casa deixa sem casa ativa'
);

select ok(
  not has_function_privilege('authenticated', 'public.handle_member_removed()', 'EXECUTE'),
  'a função do gatilho continua fechada para o cliente'
);

select * from finish();
rollback;
