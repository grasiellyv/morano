-- =============================================================================
-- MORANO — Compras com missões: taxonomia de mission passa de 3 para 4 valores
-- =============================================================================
-- Mapeamento: reposicao -> abastecimento, ocasioes -> ocasiao, abastecimento -> mes.
-- Ordem: a CHECK antiga sai ANTES do backfill (o backfill grava 'mes' e 'ocasiao',
-- que a CHECK antiga rejeita); a CHECK nova entra DEPOIS.
-- Re-execução segura: o bloco do backfill só roda enquanto a CHECK ainda é a antiga
-- (sem 'semana'). Sem essa guarda, um segundo run converteria 'abastecimento' -> 'mes'
-- em linhas já convertidas de 'reposicao'.

do $$
begin
  if exists (
    select 1 from pg_constraint
    where conrelid = 'public.shopping_items'::regclass
      and conname = 'shopping_items_mission_check'
      and pg_get_constraintdef(oid) not like '%semana%'
  ) then
    alter table public.shopping_items drop constraint shopping_items_mission_check;
    alter table public.shopping_lists drop constraint if exists shopping_lists_mission_check;

    update public.shopping_items set mission = case mission
      when 'reposicao' then 'abastecimento'
      when 'ocasioes' then 'ocasiao'
      when 'abastecimento' then 'mes'
      else mission
    end
    where mission is not null;

    update public.shopping_lists set mission = case mission
      when 'reposicao' then 'abastecimento'
      when 'ocasioes' then 'ocasiao'
      when 'abastecimento' then 'mes'
      else mission
    end
    where mission is not null;
  end if;
end $$;

alter table public.shopping_items drop constraint if exists shopping_items_mission_check;
alter table public.shopping_items add constraint shopping_items_mission_check
  check (mission in ('abastecimento', 'mes', 'semana', 'ocasiao'));

alter table public.shopping_lists drop constraint if exists shopping_lists_mission_check;
alter table public.shopping_lists add constraint shopping_lists_mission_check
  check (mission in ('abastecimento', 'mes', 'semana', 'ocasiao'));
