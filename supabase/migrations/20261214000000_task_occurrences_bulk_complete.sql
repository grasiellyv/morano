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
  if p_occurrence_ids is null or cardinality(p_occurrence_ids) > 100 then
    raise exception using errcode = '22023', message = 'too_many_occurrence_ids';
  end if;

  foreach v_id in array p_occurrence_ids loop
    v_access := public.task_occurrence_access(v_id);
    if v_access->>'result' <> 'ok' then
      v_skipped := v_skipped || v_id;
      continue;
    end if;

    -- Já tratada (concluída/pulada/perdida por outra pessoa, ou id repetido na mesma seleção):
    -- pula, sem reescrever completed_at/completed_by. task_occurrence_access só nega por
    -- membership/permissão/escopo, não por status — essa checagem é só nossa, aqui.
    if v_access->>'status' <> 'pending' then
      v_skipped := v_skipped || v_id;
      continue;
    end if;

    -- `and status = 'pending'` fecha a corrida com outra pessoa completando/pulando a mesma
    -- ocorrência entre a leitura acima e este update: só uma das duas vence a escrita.
    update public.task_occurrences
    set status = 'completed', completed_at = now(), completed_by = (select auth.uid())
    where id = v_id and status = 'pending';

    if found then
      v_completed := v_completed || v_id;
    else
      v_skipped := v_skipped || v_id;
    end if;
  end loop;

  return jsonb_build_object('completed', v_completed, 'skipped', v_skipped);
end;
$$;

revoke all on function public.complete_task_occurrences_bulk(uuid[]) from public, anon;
grant execute on function public.complete_task_occurrences_bulk(uuid[]) to authenticated;
