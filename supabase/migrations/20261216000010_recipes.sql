-- Caderno de receitas. home_id null = receita "só minha" (só quem criou vê);
-- home_id preenchido = receita da casa (todos os moradores veem e editam).

create table public.recipes (
  id          uuid        primary key default gen_random_uuid(),
  home_id     uuid        references public.homes(id) on delete cascade,
  -- set null: receita da casa continua quando quem criou apaga a conta.
  author_id   uuid        default auth.uid() references public.profiles(id) on delete set null,
  event_id    uuid        references public.events(id) on delete set null,
  title       text        not null check (char_length(btrim(title)) between 1 and 200),
  photo_url   text,
  favorite    boolean     not null default false,
  created_at  timestamptz not null default now()
);

create index recipes_home_id_idx on public.recipes (home_id);
create index recipes_author_id_idx on public.recipes (author_id);
create index recipes_event_id_idx on public.recipes (event_id);

create table public.recipe_steps (
  id         uuid primary key default gen_random_uuid(),
  recipe_id  uuid not null references public.recipes(id) on delete cascade,
  position   int  not null,
  text       text not null check (char_length(text) between 1 and 1000)
);
create index recipe_steps_recipe_id_idx on public.recipe_steps (recipe_id, position);

create table public.recipe_ingredients (
  id         uuid    primary key default gen_random_uuid(),
  recipe_id  uuid    not null references public.recipes(id) on delete cascade,
  position   int     not null,
  name       text    not null check (char_length(btrim(name)) between 1 and 120),
  quantity   numeric check (quantity > 0 and quantity <= 9999),
  unit       public.shopping_unit
);
create index recipe_ingredients_recipe_id_idx on public.recipe_ingredients (recipe_id, position);

alter table public.recipes enable row level security;
alter table public.recipe_steps enable row level security;
alter table public.recipe_ingredients enable row level security;

revoke all on public.recipes, public.recipe_steps, public.recipe_ingredients from anon, authenticated;
grant select, delete on public.recipes to authenticated;
grant insert (home_id, title) on public.recipes to authenticated;
grant update (title, favorite) on public.recipes to authenticated;
grant select, delete on public.recipe_steps to authenticated;
grant insert (recipe_id, position, text) on public.recipe_steps to authenticated;
grant select, delete on public.recipe_ingredients to authenticated;
grant insert (recipe_id, position, name, quantity, unit) on public.recipe_ingredients to authenticated;

create policy recipes_select on public.recipes
  for select to authenticated
  using (
    (home_id is not null and public.is_home_member(home_id))
    or (home_id is null and author_id = (select auth.uid()))
  );
create policy recipes_insert on public.recipes
  for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and (home_id is null or public.is_home_member(home_id))
  );
create policy recipes_update on public.recipes
  for update to authenticated
  using (
    (home_id is not null and public.is_home_member(home_id))
    or (home_id is null and author_id = (select auth.uid()))
  )
  with check (
    (home_id is not null and public.is_home_member(home_id))
    or (home_id is null and author_id = (select auth.uid()))
  );
create policy recipes_delete on public.recipes
  for delete to authenticated
  using (
    (home_id is not null and public.is_home_member(home_id))
    or (home_id is null and author_id = (select auth.uid()))
  );

-- Filhos: visíveis/graváveis exatamente quando a receita é visível (a subconsulta passa pela RLS de recipes).
create policy recipe_steps_all on public.recipe_steps
  for all to authenticated
  using (exists (select 1 from public.recipes r where r.id = recipe_steps.recipe_id))
  with check (exists (select 1 from public.recipes r where r.id = recipe_steps.recipe_id));
create policy recipe_ingredients_all on public.recipe_ingredients
  for all to authenticated
  using (exists (select 1 from public.recipes r where r.id = recipe_ingredients.recipe_id))
  with check (exists (select 1 from public.recipes r where r.id = recipe_ingredients.recipe_id));

-- Cria (p_id null) ou edita a receita com ingredientes e passos numa transação só.
-- security invoker: RLS vale para tudo. A casa vem de profiles.current_home_id.
create function public.save_recipe(
  p_id uuid,
  p_personal boolean,
  p_title text,
  p_ingredients jsonb,
  p_steps jsonb
)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_id uuid := p_id;
  v_home uuid;
begin
  if v_id is null then
    if not p_personal then
      select current_home_id into v_home from public.profiles where id = auth.uid();
      if v_home is null then
        raise exception using errcode = '42501', message = 'no_home';
      end if;
    end if;
    insert into public.recipes (home_id, title) values (v_home, btrim(p_title)) returning id into v_id;
  else
    update public.recipes set title = btrim(p_title) where id = v_id;
    if not found then
      raise exception using errcode = 'P0002', message = 'recipe_not_found';
    end if;
    delete from public.recipe_steps where recipe_id = v_id;
    delete from public.recipe_ingredients where recipe_id = v_id;
  end if;

  insert into public.recipe_ingredients (recipe_id, position, name, quantity, unit)
  select v_id, e.ord, btrim(e.value->>'name'), (e.value->>'quantity')::numeric,
         (e.value->>'unit')::public.shopping_unit
  from jsonb_array_elements(p_ingredients) with ordinality as e(value, ord);

  insert into public.recipe_steps (recipe_id, position, text)
  select v_id, e.ord, e.value
  from jsonb_array_elements_text(p_steps) with ordinality as e(value, ord);

  return v_id;
end;
$$;

revoke all on function public.save_recipe(uuid, boolean, text, jsonb, jsonb) from public, anon;
grant execute on function public.save_recipe(uuid, boolean, text, jsonb, jsonb) to authenticated;

-- Excluir a conta apaga as receitas "só minhas" (a FK sozinha as deixaria órfãs).
create function public.delete_private_recipes()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.recipes where author_id = old.id and home_id is null;
  return old;
end;
$$;

revoke all on function public.delete_private_recipes() from public, anon, authenticated;

create trigger on_profile_deleted_private_recipes
  before delete on public.profiles
  for each row execute function public.delete_private_recipes();
