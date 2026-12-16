-- pgTAP: quem pode apagar equipamento e anexo.
-- A = dono · M e N = moradores da mesma casa.
begin;
create extension if not exists pgtap with schema extensions;

select plan(9);

do $$
begin
  perform set_config('t.a', tests.create_user('a31@morano.test')::text, true);
  perform set_config('t.m', tests.create_user('m31@morano.test')::text, true);
  perform set_config('t.n', tests.create_user('n31@morano.test')::text, true);
  perform set_config('t.home', gen_random_uuid()::text, true);
  insert into public.homes (id, name, created_by) values (current_setting('t.home')::uuid, 'Casa', current_setting('t.a')::uuid);
  insert into public.home_members (home_id, user_id, role) values
    (current_setting('t.home')::uuid, current_setting('t.m')::uuid, 'member'),
    (current_setting('t.home')::uuid, current_setting('t.n')::uuid, 'member');
  update public.subscriptions set plan = 'pro' where user_id = current_setting('t.a')::uuid;
  insert into public.appliances (home_id, name) values (current_setting('t.home')::uuid, 'Antigo');
end $$;

select tests.authenticate_as(current_setting('t.m')::uuid);
select lives_ok(
  format($$ insert into public.appliances (home_id, name) values (%L, 'Do M'), (%L, 'Do M com nota do dono') $$,
         current_setting('t.home'), current_setting('t.home')),
  'morador cadastra equipamento'
);
select is(
  (select created_by from public.appliances where name = 'Do M'), current_setting('t.m')::uuid,
  'o banco registra quem cadastrou'
);
select throws_ok(
  format($$ insert into public.appliances (home_id, name, created_by) values (%L, 'Forjado', %L) $$,
         current_setting('t.home'), current_setting('t.a')),
  '42501', null, 'o cliente não escolhe created_by'
);
select is(
  tests.affected_rows($$ delete from public.appliances where name = 'Antigo' $$),
  0, 'morador não apaga equipamento sem autor registrado'
);

reset role;
select tests.authenticate_as(current_setting('t.a')::uuid);
insert into public.attachments (id, home_id, appliance_id, kind, file_path, file_name, mime_type, size_bytes)
select '31313131-3131-4131-8131-313131313131', home_id, id, 'document',
       home_id || '/31313131-3131-4131-8131-313131313131/nf.pdf', 'nf.pdf', 'application/pdf', 10
from public.appliances where name = 'Do M com nota do dono';

reset role;
select tests.authenticate_as(current_setting('t.n')::uuid);
select is(
  tests.affected_rows($$ delete from public.appliances where name = 'Do M' $$),
  0, 'outro morador não apaga o equipamento do M'
);
select is(
  tests.affected_rows($$ update public.attachments set file_name = 'outro.pdf' where file_name = 'nf.pdf' $$),
  0, 'outro morador não mexe no anexo do dono'
);

reset role;
select tests.authenticate_as(current_setting('t.m')::uuid);
select is(
  tests.affected_rows($$ delete from public.appliances where name = 'Do M com nota do dono' $$),
  0, 'quem cadastrou não apaga se há anexo de outra pessoa'
);
select is(
  tests.affected_rows($$ delete from public.appliances where name = 'Do M' $$),
  1, 'quem cadastrou apaga o próprio equipamento'
);

reset role;
select tests.authenticate_as(current_setting('t.a')::uuid);
select is(
  tests.affected_rows($$ delete from public.appliances where name in ('Antigo', 'Do M com nota do dono') $$),
  2, 'o dono apaga qualquer equipamento da casa'
);

select * from finish();
rollback;
