-- Estoque/despensa: o que a casa já tem. Sem vínculo persistente com shopping_items.

create table public.pantry_items (
  id            uuid        primary key default gen_random_uuid(),
  home_id       uuid        not null references public.homes(id) on delete cascade,
  name          text        not null check (char_length(btrim(name)) between 1 and 200),
  quantity      numeric     not null default 0 check (quantity >= 0 and quantity <= 9999),
  unit          public.shopping_unit not null,
  low_threshold numeric     not null default 0 check (low_threshold >= 0 and low_threshold <= 9999),
  created_at    timestamptz not null default now()
);

create index pantry_items_home_id_idx on public.pantry_items (home_id);

alter table public.pantry_items enable row level security;

revoke all on public.pantry_items from anon, authenticated;
grant select, delete on public.pantry_items to authenticated;
grant insert (home_id, name, quantity, unit, low_threshold) on public.pantry_items to authenticated;
grant update (name, quantity, unit, low_threshold) on public.pantry_items to authenticated;

create policy pantry_items_select on public.pantry_items
  for select to authenticated using (public.is_home_member(home_id));
create policy pantry_items_insert on public.pantry_items
  for insert to authenticated with check (public.is_home_member(home_id));
create policy pantry_items_update on public.pantry_items
  for update to authenticated
  using (public.is_home_member(home_id)) with check (public.is_home_member(home_id));
create policy pantry_items_delete on public.pantry_items
  for delete to authenticated using (public.is_home_member(home_id));
