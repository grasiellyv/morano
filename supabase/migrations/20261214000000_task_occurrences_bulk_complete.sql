-- Concluir várias ocorrências de uma vez (seleção múltipla na visão Dia da Rotina).
-- Reusa `public.task_occurrence_access` (mesma regra de permissão de completar/desfazer/pular)
-- num loop, uma linha por id — sem reimplementar a checagem de acesso.

create function public.complete_task_occurrences_bulk(p_occurrence_ids uuid[])
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_id uuid;
  v_access jsonb;
  v_completed uuid[] := '{}';
  v_skipped uuid[] := '{}';
begin
  foreach v_id in array p_occurrence_ids loop
    v_access := public.task_occurrence_access(v_id);
    if v_access->>'result' <> 'ok' then
      v_skipped := v_skipped || v_id;
      continue;
    end if;

    -- Já concluída (por outra pessoa, ou id repetido na mesma seleção): pula, sem reescrever
    -- completed_at/completed_by. task_occurrence_access só nega por membership/permissão/escopo,
    -- não por status — essa checagem é só nossa, aqui.
    if v_access->>'status' = 'completed' then
      v_skipped := v_skipped || v_id;
      continue;
    end if;

    update public.task_occurrences
    set status = 'completed', completed_at = now(), completed_by = (select auth.uid())
    where id = v_id;
    v_completed := v_completed || v_id;
  end loop;

  return jsonb_build_object('completed', v_completed, 'skipped', v_skipped);
end;
$$;

revoke all on function public.complete_task_occurrences_bulk(uuid[]) from public, anon;
grant execute on function public.complete_task_occurrences_bulk(uuid[]) to authenticated;
