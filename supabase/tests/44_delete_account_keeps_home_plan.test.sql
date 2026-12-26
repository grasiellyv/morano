-- pgTAP: quando quem criou a casa exclui a conta, o plano da casa passa a ser o de quem herdou.
-- U (PRO) criou H com M (PRO, mais antigo) e N (grátis), e G, onde O (grátis) já é dono.
-- U também é morador de P, criada por R (PRO): não pode mudar.
begin;
create extension if not exists pgtap with schema extensions;

select plan(7);

do $$
declare
  u uuid := tests.create_user('u44@morano.test');
  m uuid := tests.create_user('m44@morano.test');
  n uuid := tests.create_user('n44@morano.test');
  o uuid := tests.create_user('o44@morano.test');
  r uuid := tests.create_user('r44@morano.test');
  h uuid := gen_random_uuid();
  g uuid := gen_random_uuid();
  p uuid := gen_random_uuid();
begin
  perform set_config('t.u', u::text, true);
  perform set_config('t.m', m::text, true);
  perform set_config('t.n', n::text, true);
  perform set_config('t.o', o::text, true);
  perform set_config('t.r', r::text, true);
  perform set_config('t.h', h::text, true);
  perform set_config('t.g', g::text, true);
  perform set_config('t.p', p::text, true);

  -- Os usuários de teste já nascem PRO: o plano é definido explicitamente.
  update public.subscriptions set plan = 'pro', status = 'active', current_period_end = null
  where user_id in (u, m, r);
  update public.subscriptions set plan = 'free' where user_id in (n, o);

  insert into public.homes (id, name, created_by) values
    (h, 'Compartilhada 44', u), (g, 'Com outro dono 44', u), (p, 'De outra pessoa 44', r);
  insert into public.home_members (home_id, user_id, role, created_at) values
    (h, m, 'member', now() + interval '1 minute'),
    (h, n, 'admin', now() + interval '2 minutes'),
    (g, o, 'owner', now() + interval '3 minutes'),
    (p, u, 'member', now() + interval '4 minutes');
end $$;

select is(public.home_owner_plan(current_setting('t.h')::uuid), 'pro'::public.subscription_plan, 'antes: a casa é PRO pelo criador');

select tests.authenticate_as(current_setting('t.u')::uuid);
select lives_ok($$ select public.delete_my_account() $$, 'o criador exclui a conta');
select tests.clear_authentication(); reset role;

select is(
  (select created_by from public.homes where id = current_setting('t.h')::uuid),
  current_setting('t.m')::uuid,
  'o morador mais antigo, que virou dono, passa a ser o criador'
);
select is(public.home_owner_plan(current_setting('t.h')::uuid), 'pro'::public.subscription_plan, 'e a casa continua PRO porque ele é PRO');
select is(
  (select created_by from public.homes where id = current_setting('t.g')::uuid),
  current_setting('t.o')::uuid,
  'se já havia outro dono, é ele o novo criador'
);
select is(public.home_owner_plan(current_setting('t.g')::uuid), 'free'::public.subscription_plan, 'o plano da casa segue o de quem herdou (grátis)');
select is(
  (select created_by from public.homes where id = current_setting('t.p')::uuid),
  current_setting('t.r')::uuid,
  'casa criada por outra pessoa não muda'
);

select * from finish();
rollback;
