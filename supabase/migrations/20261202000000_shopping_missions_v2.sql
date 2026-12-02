-- =============================================================================
-- MORANO — Compras com missões: taxonomia de mission passa de 3 para 4 valores
-- =============================================================================
-- Mapeamento: reposicao -> abastecimento, ocasioes -> ocasiao, abastecimento -> mes.
-- Ordem obrigatória: backfill ANTES de trocar a CHECK, senão a conversão viola
-- a constraint antiga no meio da migração.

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

alter table public.shopping_items drop constraint if exists shopping_items_mission_check;
alter table public.shopping_items add constraint shopping_items_mission_check
  check (mission in ('abastecimento', 'mes', 'semana', 'ocasiao'));

alter table public.shopping_lists drop constraint if exists shopping_lists_mission_check;
alter table public.shopping_lists add constraint shopping_lists_mission_check
  check (mission in ('abastecimento', 'mes', 'semana', 'ocasiao'));
