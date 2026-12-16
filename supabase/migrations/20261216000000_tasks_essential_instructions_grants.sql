-- As colunas is_essential (20261119050000) e instructions (20261119060000) foram criadas sem
-- GRANT por coluna. Como `tasks` só concede INSERT/UPDATE coluna a coluna e as actions de criar
-- e editar tarefa sempre enviam as duas, o Postgres recusava a operação inteira (42501).
-- A RLS de `tasks` não muda: continua decidindo QUEM pode gravar.
grant insert (is_essential, instructions) on public.tasks to authenticated;
grant update (is_essential, instructions) on public.tasks to authenticated;
