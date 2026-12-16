-- pgTAP: feedback_submissions — cada pessoa só vê e cria as próprias, com número de ticket.
begin;
create extension if not exists pgtap with schema extensions;

select plan(5);

do $$
begin
  perform set_config('t.a', tests.create_user('a22@morano.test')::text, true);
  perform set_config('t.b', tests.create_user('b22@morano.test')::text, true);
  perform set_config('t.home_b', gen_random_uuid()::text, true);
  insert into public.homes (id, name, created_by) values
    (current_setting('t.home_b')::uuid, 'Casa B22', current_setting('t.b')::uuid);
end $$;

select tests.authenticate_as(current_setting('t.a')::uuid);
select lives_ok($q$insert into public.feedback_submissions (message) values ('Quero modo offline')$q$, 'envia feedback');
select ok((select ticket_number > 0 and status = 'novo' from public.feedback_submissions), 'nasce com ticket e status novo');
select throws_ok($q$insert into public.feedback_submissions (message) values ('   ')$q$, '23514', null, 'mensagem em branco é rejeitada');
select throws_ok(
  format($q$insert into public.feedback_submissions (home_id, message) values (%L, 'oi')$q$, current_setting('t.home_b')),
  '42501', null, 'não associa feedback a uma casa alheia'
);

select tests.clear_authentication(); reset role;
select tests.authenticate_as(current_setting('t.b')::uuid);
select is((select count(*)::int from public.feedback_submissions), 0, 'outra pessoa não vê o meu feedback');

select * from finish();
rollback;
