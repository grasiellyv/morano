-- O beta aberto acabou: cadastro novo entra no plano grátis. Testers são promovidos à mão
-- (update public.subscriptions set plan = 'pro' ...). Contas que já existem não mudam.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, full_name, terms_accepted_at)
  values (
    new.id,
    nullif(left(btrim(new.raw_user_meta_data ->> 'full_name'), 120), ''),
    case when new.raw_user_meta_data ->> 'terms_accepted' = 'true' then now() end
  );

  insert into public.subscriptions (user_id, plan, status, provider, current_period_start, current_period_end)
  values (new.id, 'free', 'active', 'none', now(), null);

  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;
