"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/require-user";
import {
  type FormState,
  fieldErrorsFrom,
  textField,
} from "@/features/auth/form-state";
import { trackEvent } from "@/lib/telemetry";
import { getLocalDateString, addDaysStr } from "@/lib/dates";
import {
  generateOccurrenceDates,
  type RoutineRule,
} from "@/features/tasks/rules/recurrence";
import { applyRetroactivePolicy } from "@/features/tasks/rules/missed-policy";
import { extendWindow } from "@/features/tasks/extend-window";
import {
  createTaskSchema,
  updateTaskMetaSchema,
  editTaskRuleSchema,
} from "@/features/tasks/schemas";
import { PLAN_LIMIT_ERRORS } from "@/constants/plans";
import { getMemberPermissions } from "@/features/members/permissions";

/**
 * Extende a janela de ocorrências para todas as rotinas ativas de uma home.
 * Swallows ALL errors — nunca re-lança; a página deve renderizar mesmo se falhar.
 * (Como server action, confere que a casa é a do usuário; a lógica está em `extendWindow`.)
 */
export async function extendWindowForHome(
  homeId: string,
  homeTimezone: string,
): Promise<void> {
  try {
    const { id: userId } = await requireUser();
    const supabase = await createClient();
    const { data: profile } = await supabase
      .from("profiles")
      .select("current_home_id")
      .eq("id", userId)
      .maybeSingle();
    if (profile?.current_home_id !== homeId) return;
    await extendWindow(supabase, homeId, homeTimezone);
  } catch {
    // Swallow all errors — page must render even if extension fails
  }
}

export async function createTask(_: FormState, fd: FormData): Promise<FormState> {
  const { id: userId } = await requireUser();
  const supabase = await createClient();

  // Buscar current_home_id do perfil
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("current_home_id")
    .eq("id", userId)
    .maybeSingle();

  if (profileError || !profile?.current_home_id) {
    return { status: "error", message: "Casa não encontrada. Tente novamente." };
  }
  const homeId = profile.current_home_id;

  // Buscar timezone da home
  const { data: home, error: homeError } = await supabase
    .from("homes")
    .select("timezone")
    .eq("id", homeId)
    .maybeSingle();

  if (homeError || !home) {
    return { status: "error", message: "Casa não encontrada. Tente novamente." };
  }
  const timezone = home.timezone;

  const perms = await getMemberPermissions(supabase, userId, homeId);
  if (!perms.bypass && !perms.can_manage_tasks) {
    return { status: "error", message: "Sem permissão para gerenciar tarefas." };
  }

  // Validar com createTaskSchema
  const rawWeekdays = textField(fd, "weekdays");
  const parsed = createTaskSchema.safeParse({
    title: textField(fd, "title"),
    description: textField(fd, "description") || undefined,
    instructions: textField(fd, "instructions") || undefined,
    priority: textField(fd, "priority"),
    is_essential: textField(fd, "is_essential"),
    room_id: textField(fd, "room_id") || null,
    due_time: textField(fd, "due_time") || null,
    frequency_type: textField(fd, "frequency_type"),
    interval_value: textField(fd, "interval_value") || null,
    interval_unit: textField(fd, "interval_unit") || null,
    weekdays: rawWeekdays || null,
    month_day: textField(fd, "month_day") || null,
    start_date: textField(fd, "start_date"),
    end_date: textField(fd, "end_date") || null,
  });

  if (!parsed.success) {
    return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error) };
  }

  if (!perms.bypass && perms.task_room_ids.length > 0 && parsed.data.room_id) {
    if (!perms.task_room_ids.includes(parsed.data.room_id)) {
      return { status: "error", message: "Sem acesso a este cômodo." };
    }
  }

  // Insert task (omitir created_by — sem grant)
  const { data: task, error: taskError } = await supabase
    .from("tasks")
    .insert({
      home_id: homeId,
      title: parsed.data.title,
      description: parsed.data.description ?? null,
      instructions: parsed.data.instructions ?? null,
      priority: parsed.data.priority,
      is_essential: parsed.data.is_essential,
      room_id: parsed.data.room_id ?? null,
      due_time: parsed.data.due_time ?? null,
      source: "manual",
      status: "active",
    })
    .select("id")
    .maybeSingle();

  if (taskError || !task) {
    if (taskError?.message === "plan_limit_tasks") {
      return { status: "error", message: PLAN_LIMIT_ERRORS.plan_limit_tasks };
    }
    return { status: "error", message: "Erro ao criar tarefa. Tente novamente." };
  }

  const today = getLocalDateString(timezone);
  const yesterday = addDaysStr(today, -1);
  const newUntil = addDaysStr(today, 56);

  // Build rule first — needed for occurrence generation before routine INSERT
  const rule: RoutineRule = {
    frequency_type: parsed.data.frequency_type,
    interval_value: parsed.data.interval_value ?? null,
    interval_unit: parsed.data.interval_unit ?? null,
    weekdays: parsed.data.weekdays ?? null,
    month_day: parsed.data.month_day ?? null,
    start_date: parsed.data.start_date,
    end_date: parsed.data.end_date ?? null,
  };

  // Same split as extendWindowForHome
  let retroToInsert: string[] = [];
  let ungeneratedCount = 0;
  if (parsed.data.start_date <= yesterday) {
    const retroDates = generateOccurrenceDates(rule, parsed.data.start_date, yesterday);
    const policy = applyRetroactivePolicy(retroDates, today);
    retroToInsert = policy.toInsert;
    ungeneratedCount = policy.ungeneratedCount;
  }

  // Future portion (today to today+56)
  const futureDates = generateOccurrenceDates(rule, today, newUntil);

  const allDates = [...retroToInsert, ...futureDates];

  // Insert routine
  const { error: routineError } = await supabase.from("routines").insert({
    task_id: task.id,
    home_id: homeId,
    frequency_type: parsed.data.frequency_type,
    interval_value: parsed.data.interval_value ?? undefined,
    interval_unit: parsed.data.interval_unit ?? undefined,
    weekdays: parsed.data.weekdays ?? undefined,
    month_day: parsed.data.month_day ?? null,
    start_date: parsed.data.start_date,
    end_date: parsed.data.end_date ?? null,
    generated_until: newUntil,
    ungenerated_count: ungeneratedCount,
    is_active: true,
  });

  if (routineError) {
    return { status: "error", message: "Erro ao configurar recorrência. Tente novamente." };
  }

  if (allDates.length > 0) {
    const occurrences = allDates.map((d) => ({
      task_id: task.id,
      home_id: homeId,
      original_date: d,
      scheduled_for: d,
      status: "pending" as const,
    }));

    await supabase
      .from("task_occurrences")
      .upsert(occurrences, { onConflict: "task_id,original_date", ignoreDuplicates: true });
  }

  await trackEvent(userId, homeId, "task_created");
  revalidatePath("/rotina");
  revalidatePath("/rotina/ocorrencia/[id]", "page");
  revalidatePath("/rotina/calendario");
  revalidatePath("/inicio");
  revalidatePath("/casa");

  return { status: "success", message: "Tarefa criada." };
}

// ---------------------------------------------------------------------------
// Operações em ocorrências
// ---------------------------------------------------------------------------

/** Rotas que mostram o status de uma ocorrência. */
function revalidateOccurrencePaths() {
  revalidatePath("/rotina");
  revalidatePath("/rotina/ocorrencia/[id]", "page");
  revalidatePath("/rotina/calendario");
  revalidatePath("/rotina/historico");
  revalidatePath("/inicio");
}

export async function completeOccurrence(
  _: FormState,
  fd: FormData,
): Promise<FormState> {
  const { id: userId } = await requireUser();
  const supabase = await createClient();

  const occurrenceId = textField(fd, "occurrence_id");
  if (!occurrenceId) return { status: "error", message: "ID inválido." };

  // Uma ida só ao banco: a função confere membro, permissão de concluir e escopo de cômodos
  // (as mesmas regras de antes) e atualiza. Antes eram ~5 idas sequenciais ao Supabase remoto.
  const { data, error } = await supabase.rpc("complete_task_occurrence", {
    p_occurrence_id: occurrenceId,
  });

  if (error || !data) {
    return { status: "error", message: "Erro ao concluir. Tente novamente." };
  }

  const outcome = data as { result?: string; home_id?: string };
  switch (outcome.result) {
    case "completed":
      break;
    case "forbidden":
      return { status: "error", message: "Sem permissão para concluir tarefas." };
    case "forbidden_room":
      return { status: "error", message: "Sem acesso a este cômodo." };
    case "not_found":
      return { status: "error", message: "Ocorrência não encontrada." };
    default:
      return { status: "error", message: "Erro ao concluir. Tente novamente." };
  }

  // Telemetria depois da resposta: não segura a bolinha por mais dois round-trips.
  const homeId = outcome.home_id ?? null;
  after(() => trackEvent(userId, homeId, "occurrence_completed"));
  // A tela de Rotina já atualiza sozinha (UI otimista): `no_refresh` evita reler a página inteira.
  if (textField(fd, "no_refresh") !== "1") revalidateOccurrencePaths();

  return { status: "success" };
}

/**
 * Conclui várias ocorrências de uma vez (seleção múltipla na visão Dia). `occurrence_ids` vem
 * como JSON (mesmo formato de `weekdays` no formulário de tarefa) — um único campo de FormData.
 * A RPC devolve quem foi concluída e quem foi pulada (não existe, não é da casa, sem permissão);
 * os ids voltam em `meta` (separados por vírgula) para a tela aplicar a UI otimista e avisar
 * sobre as puladas, sem precisar reler a página inteira.
 */
export async function completeOccurrencesBulk(
  _: FormState,
  fd: FormData,
): Promise<FormState> {
  await requireUser();
  const supabase = await createClient();

  const raw = textField(fd, "occurrence_ids");
  let ids: string[] = [];
  if (raw) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        ids = parsed.filter((v): v is string => typeof v === "string" && v.length > 0);
      }
    } catch {
      // JSON inválido vira lista vazia — mesma mensagem de "nada selecionado"
    }
  }

  if (ids.length === 0) {
    return { status: "error", message: "Nenhuma ocorrência selecionada." };
  }

  const { data, error } = await supabase.rpc("complete_task_occurrences_bulk", {
    p_occurrence_ids: ids,
  });

  if (error || !data) {
    return { status: "error", message: "Erro ao concluir. Tente novamente." };
  }

  const outcome = data as { completed?: string[]; skipped?: string[] };
  const completed = outcome.completed ?? [];
  const skipped = outcome.skipped ?? [];

  if (textField(fd, "no_refresh") !== "1") revalidateOccurrencePaths();

  const meta = { completed: completed.join(","), skipped: skipped.join(",") };

  if (completed.length === 0) {
    return {
      status: "error",
      message: "Não foi possível concluir as ocorrências selecionadas.",
      meta,
    };
  }

  if (skipped.length > 0) {
    return {
      status: "success",
      message: `${completed.length} concluída(s). ${skipped.length} não puderam ser concluídas.`,
      meta,
    };
  }

  return { status: "success", message: `${completed.length} concluída(s).`, meta };
}

export async function undoComplete(
  _: FormState,
  fd: FormData,
): Promise<FormState> {
  await requireUser();
  const supabase = await createClient();

  const occurrenceId = textField(fd, "occurrence_id");
  if (!occurrenceId) return { status: "error", message: "ID inválido." };

  // Uma ida só ao banco: confere membro, permissão e escopo, exige "concluída" e "mesmo dia no fuso
  // da casa", e desfaz. Antes eram ~5 idas sequenciais.
  const { data, error } = await supabase.rpc("undo_task_occurrence", { p_occurrence_id: occurrenceId });
  if (error || !data) return { status: "error", message: "Erro ao desfazer. Tente novamente." };

  switch ((data as { result?: string }).result) {
    case "undone":
      break;
    case "forbidden":
      return { status: "error", message: "Sem permissão para desfazer conclusão." };
    case "forbidden_room":
      return { status: "error", message: "Sem acesso a este cômodo." };
    case "not_completed":
      return { status: "error", message: "Esta ocorrência não está concluída." };
    case "wrong_day":
      return { status: "error", message: "Só é possível desfazer no mesmo dia" };
    case "not_found":
      return { status: "error", message: "Ocorrência não encontrada." };
    default:
      return { status: "error", message: "Erro ao desfazer. Tente novamente." };
  }

  if (textField(fd, "no_refresh") !== "1") revalidateOccurrencePaths();
  return { status: "success" };
}

export async function skipOccurrence(
  _: FormState,
  fd: FormData,
): Promise<FormState> {
  await requireUser();
  const supabase = await createClient();

  const occurrenceId = textField(fd, "occurrence_id");
  if (!occurrenceId) return { status: "error", message: "ID inválido." };

  // Uma ida só ao banco (mesmas regras de permissão de concluir/desfazer).
  const { data, error } = await supabase.rpc("skip_task_occurrence", { p_occurrence_id: occurrenceId });
  if (error || !data) return { status: "error", message: "Erro ao pular. Tente novamente." };

  switch ((data as { result?: string }).result) {
    case "skipped":
      break;
    case "forbidden":
      return { status: "error", message: "Sem permissão para pular tarefas." };
    case "forbidden_room":
      return { status: "error", message: "Sem acesso a este cômodo." };
    case "not_found":
      return { status: "error", message: "Ocorrência não encontrada." };
    default:
      return { status: "error", message: "Erro ao pular. Tente novamente." };
  }

  if (textField(fd, "no_refresh") !== "1") revalidateOccurrencePaths();
  return { status: "success" };
}

export async function undoSkipOccurrence(
  _: FormState,
  fd: FormData,
): Promise<FormState> {
  await requireUser();
  const supabase = await createClient();

  const occurrenceId = textField(fd, "occurrence_id");
  if (!occurrenceId) return { status: "error", message: "ID inválido." };

  // Mesma regra de acesso de pular/concluir; devolve também o status atual.
  const { data, error } = await supabase.rpc("task_occurrence_access", { p_occurrence_id: occurrenceId });
  if (error || !data) return { status: "error", message: "Erro ao desfazer. Tente novamente." };

  const access = data as { result?: string; status?: string };
  switch (access.result) {
    case "ok":
      break;
    case "forbidden":
      return { status: "error", message: "Sem permissão para pular tarefas." };
    case "forbidden_room":
      return { status: "error", message: "Sem acesso a este cômodo." };
    case "not_found":
      return { status: "error", message: "Ocorrência não encontrada." };
    default:
      return { status: "error", message: "Erro ao desfazer. Tente novamente." };
  }

  const changed = { status: "error", message: "Não foi possível desfazer. A tarefa mudou." } as const;
  if (access.status !== "skipped") return changed;

  // Atualização guardada: só volta se ainda estiver pulada. Pular só muda `status`, então o inverso
  // também. 0 linhas afetadas (mudou no meio) nunca é sucesso.
  const { data: updated, error: updateError } = await supabase
    .from("task_occurrences")
    .update({ status: "pending", completed_at: null, completed_by: null })
    .eq("id", occurrenceId)
    .eq("status", "skipped")
    .select("id");
  if (updateError) return { status: "error", message: "Erro ao desfazer. Tente novamente." };
  if (!updated || updated.length !== 1) return changed;

  if (textField(fd, "no_refresh") !== "1") revalidateOccurrencePaths();
  return { status: "success" };
}

export async function postponeOccurrence(
  _: FormState,
  fd: FormData,
): Promise<FormState> {
  await requireUser();
  const supabase = await createClient();

  const occurrenceId = textField(fd, "occurrence_id");
  const newDate = textField(fd, "new_date");

  if (!occurrenceId) return { status: "error", message: "ID inválido." };
  if (!newDate || !/^\d{4}-\d{2}-\d{2}$/.test(newDate)) {
    return { status: "error", fieldErrors: { new_date: "Data inválida." } };
  }

  // Uma ida só ao banco: confere membro, permissão e escopo, a data da casa e as regras de data
  // (futuro, depois da original, antes da próxima ocorrência) e adia. Antes eram ~7 idas.
  const { data, error } = await supabase.rpc("postpone_task_occurrence", {
    p_occurrence_id: occurrenceId,
    p_new_date: newDate,
  });
  if (error || !data) return { status: "error", message: "Erro ao adiar. Tente novamente." };

  switch ((data as { result?: string }).result) {
    case "postponed":
      break;
    case "forbidden":
      return { status: "error", message: "Sem permissão para adiar tarefas." };
    case "forbidden_room":
      return { status: "error", message: "Sem acesso a este cômodo." };
    case "not_found":
      return { status: "error", message: "Ocorrência não encontrada." };
    case "not_future":
      return { status: "error", fieldErrors: { new_date: "A nova data deve ser no futuro." } };
    case "before_original":
      return { status: "error", message: "A nova data deve ser posterior à data original." };
    case "beyond_next":
      return {
        status: "error",
        fieldErrors: {
          new_date:
            "Não é possível adiar para depois da próxima ocorrência — evita duas na mesma data efetiva.",
        },
      };
    default:
      return { status: "error", message: "Erro ao adiar. Tente novamente." };
  }

  revalidatePath("/rotina");
  revalidatePath("/rotina/ocorrencia/[id]", "page");
  revalidatePath("/rotina/calendario");
  revalidatePath("/inicio");
  return { status: "success" };
}

// ---------------------------------------------------------------------------
// Edição de tarefas
// ---------------------------------------------------------------------------

export async function updateTask(_: FormState, fd: FormData): Promise<FormState> {
  const { id: userId } = await requireUser();
  const supabase = await createClient();

  const { data: profile } = await supabase
    .from("profiles")
    .select("current_home_id")
    .eq("id", userId)
    .maybeSingle();
  if (!profile?.current_home_id) return { status: "error", message: "Casa não encontrada. Tente novamente." };
  const homeId = profile.current_home_id;

  const updatePerms = await getMemberPermissions(supabase, userId, homeId);
  if (!updatePerms.bypass && !updatePerms.can_manage_tasks) {
    return { status: "error", message: "Sem permissão para gerenciar tarefas." };
  }

  const parsed = updateTaskMetaSchema.safeParse({
    id: textField(fd, "id"),
    title: textField(fd, "title"),
    description: textField(fd, "description") || undefined,
    instructions: textField(fd, "instructions") || undefined,
    priority: textField(fd, "priority"),
    is_essential: textField(fd, "is_essential"),
    room_id: textField(fd, "room_id") || null,
    due_time: textField(fd, "due_time") || null,
  });

  if (!parsed.success) {
    return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error) };
  }

  if (!updatePerms.bypass && updatePerms.task_room_ids.length > 0) {
    const { data: existingTask } = await supabase
      .from("tasks")
      .select("room_id")
      .eq("id", parsed.data.id)
      .maybeSingle();
    if (existingTask?.room_id && !updatePerms.task_room_ids.includes(existingTask.room_id)) {
      return { status: "error", message: "Sem acesso a este cômodo." };
    }
    if (parsed.data.room_id && !updatePerms.task_room_ids.includes(parsed.data.room_id)) {
      return { status: "error", message: "Sem acesso ao cômodo de destino." };
    }
  }

  // O filtro por casa impede que uma aba aberta antes de trocar de casa grave na casa antiga
  // com a permissão conferida na nova.
  const { data: updatedRows, error } = await supabase
    .from("tasks")
    .update({
      title: parsed.data.title,
      description: parsed.data.description ?? null,
      instructions: parsed.data.instructions ?? null,
      priority: parsed.data.priority,
      is_essential: parsed.data.is_essential,
      room_id: parsed.data.room_id ?? null,
      due_time: parsed.data.due_time ?? null,
    })
    .eq("id", parsed.data.id)
    .eq("home_id", homeId)
    .select("id");

  if (error) {
    return { status: "error", message: "Erro ao atualizar tarefa. Tente novamente." };
  }
  if (!updatedRows?.length) {
    return { status: "error", message: "Essa tarefa não é da casa atual. Volte para a Rotina." };
  }

  revalidatePath("/rotina");

  revalidatePath("/rotina/ocorrencia/[id]", "page");
  revalidatePath("/rotina/calendario");
  return { status: "success", message: "Tarefa atualizada." };
}

export async function editTaskRule(_: FormState, fd: FormData): Promise<FormState> {
  const { id: userId } = await requireUser();
  const supabase = await createClient();

  const parsed = editTaskRuleSchema.safeParse({
    id: textField(fd, "id"),
    frequency_type: textField(fd, "frequency_type"),
    interval_value: textField(fd, "interval_value") || null,
    interval_unit: textField(fd, "interval_unit") || null,
    weekdays: textField(fd, "weekdays") || null,
    month_day: textField(fd, "month_day") || null,
    start_date: textField(fd, "start_date"),
    end_date: textField(fd, "end_date") || null,
  });

  if (!parsed.success) {
    return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error) };
  }

  // Buscar a routine para obter home_id e timezone
  const { data: routine, error: routineError } = await supabase
    .from("routines")
    .select("id, home_id")
    .eq("task_id", parsed.data.id)
    .maybeSingle();

  if (routineError || !routine) {
    return { status: "error", message: "Rotina não encontrada." };
  }

  const rulePerms = await getMemberPermissions(supabase, userId, routine.home_id);
  if (!rulePerms.bypass && !rulePerms.can_manage_tasks) {
    return { status: "error", message: "Sem permissão para gerenciar tarefas." };
  }

  const { data: home, error: homeError } = await supabase
    .from("homes")
    .select("timezone")
    .eq("id", routine.home_id)
    .maybeSingle();

  if (homeError || !home) {
    return { status: "error", message: "Casa não encontrada." };
  }

  const homeTimezone = home.timezone;
  const today = getLocalDateString(homeTimezone);

  // Review Focus 3: delete only non-postponed pending occurrences (scheduled_for = original_date)
  // Cannot use a column-to-column filter in Supabase SDK, so: fetch + filter + delete by IDs
  const { data: pendingOccurrences } = await supabase
    .from("task_occurrences")
    .select("id, original_date, scheduled_for")
    .eq("task_id", parsed.data.id)
    .eq("status", "pending")
    .gte("original_date", today);

  if (pendingOccurrences && pendingOccurrences.length > 0) {
    const toDeleteIds = pendingOccurrences
      .filter((o) => o.scheduled_for === o.original_date)
      .map((o) => o.id);

    if (toDeleteIds.length > 0) {
      await supabase
        .from("task_occurrences")
        .delete()
        .in("id", toDeleteIds);
    }
  }

  // Reset generated_until so extendWindowForHome regenerates from today
  const yesterday = addDaysStr(today, -1);

  const { error: updateError } = await supabase
    .from("routines")
    .update({
      frequency_type: parsed.data.frequency_type,
      interval_value: parsed.data.interval_value ?? undefined,
      interval_unit: parsed.data.interval_unit ?? undefined,
      weekdays: (parsed.data.weekdays ?? []) as number[] | undefined,
      month_day: parsed.data.month_day ?? null,
      start_date: parsed.data.start_date,
      end_date: parsed.data.end_date ?? null,
      generated_until: yesterday,
    })
    .eq("task_id", parsed.data.id);

  if (updateError) {
    return { status: "error", message: "Erro ao atualizar regra. Tente novamente." };
  }

  await extendWindowForHome(routine.home_id, homeTimezone);

  revalidatePath("/rotina");

  revalidatePath("/rotina/ocorrencia/[id]", "page");
  revalidatePath("/rotina/calendario");
  return { status: "success", message: "Regra de recorrência atualizada." };
}

export async function archiveTask(_: FormState, fd: FormData): Promise<FormState> {
  const { id: userId } = await requireUser();
  const supabase = await createClient();

  const id = textField(fd, "id");
  if (!id) return { status: "error", message: "ID inválido." };

  const { data: archiveProfile } = await supabase
    .from("profiles")
    .select("current_home_id")
    .eq("id", userId)
    .maybeSingle();
  if (!archiveProfile?.current_home_id) return { status: "error", message: "Casa não encontrada. Tente novamente." };

  const archivePerms = await getMemberPermissions(supabase, userId, archiveProfile.current_home_id);
  if (!archivePerms.bypass && !archivePerms.can_manage_tasks) {
    return { status: "error", message: "Sem permissão para gerenciar tarefas." };
  }

  // Sempre arquiva (nunca apaga): o histórico fica guardado e dá para reativar. Excluir é `deleteTask`.
  const { data: archived, error } = await supabase
    .from("tasks")
    .update({ status: "archived" })
    .eq("id", id)
    .eq("home_id", archiveProfile.current_home_id)
    .select("id");

  if (error) {
    return { status: "error", message: "Erro ao descontinuar tarefa. Tente novamente." };
  }
  if (!archived || archived.length !== 1) {
    return { status: "error", message: "Não foi possível descontinuar. A tarefa mudou." };
  }

  revalidatePath("/rotina");

  revalidatePath("/rotina/ocorrencia/[id]", "page");
  revalidatePath("/rotina/calendario");
  revalidatePath("/rotina/historico");
  revalidatePath("/inicio");
  revalidatePath("/casa");
  return { status: "success", message: "Tarefa descontinuada." };
}

export async function unarchiveTask(_: FormState, fd: FormData): Promise<FormState> {
  const { id: userId } = await requireUser();
  const supabase = await createClient();

  const id = textField(fd, "id");
  if (!id) return { status: "error", message: "ID inválido." };

  const { data: profile } = await supabase
    .from("profiles")
    .select("current_home_id")
    .eq("id", userId)
    .maybeSingle();
  if (!profile?.current_home_id) return { status: "error", message: "Casa não encontrada. Tente novamente." };

  const perms = await getMemberPermissions(supabase, userId, profile.current_home_id);
  if (!perms.bypass && !perms.can_manage_tasks) {
    return { status: "error", message: "Sem permissão para gerenciar tarefas." };
  }

  const { data: reactivated, error } = await supabase
    .from("tasks")
    .update({ status: "active" })
    .eq("id", id)
    .eq("home_id", profile.current_home_id)
    .eq("status", "archived")
    .select("id");

  if (error) {
    // Reativar pode estourar o limite de tarefas ativas do plano gratuito (trigger P0001).
    if (error.message === "plan_limit_tasks") {
      return { status: "error", message: PLAN_LIMIT_ERRORS.plan_limit_tasks };
    }
    return { status: "error", message: "Erro ao reativar tarefa. Tente novamente." };
  }
  if (!reactivated || reactivated.length !== 1) {
    return { status: "error", message: "Não foi possível reativar. A tarefa mudou." };
  }

  revalidatePath("/rotina");
  revalidatePath("/rotina/ocorrencia/[id]", "page");
  revalidatePath("/rotina/calendario");
  revalidatePath("/rotina/historico");
  revalidatePath("/inicio");
  revalidatePath("/casa");
  return { status: "success", message: "Tarefa reativada." };
}

export async function deleteTask(_: FormState, fd: FormData): Promise<FormState> {
  const { id: userId } = await requireUser();
  const supabase = await createClient();

  const id = textField(fd, "id");
  if (!id) return { status: "error", message: "ID inválido." };

  const { data: deleteProfile } = await supabase
    .from("profiles")
    .select("current_home_id")
    .eq("id", userId)
    .maybeSingle();
  if (!deleteProfile?.current_home_id) return { status: "error", message: "Casa não encontrada. Tente novamente." };

  const deletePerms = await getMemberPermissions(supabase, userId, deleteProfile.current_home_id);
  if (!deletePerms.bypass && !deletePerms.can_manage_tasks) {
    return { status: "error", message: "Sem permissão para gerenciar tarefas." };
  }

  const { data: deleted, error } = await supabase
    .from("tasks")
    .delete()
    .eq("id", id)
    .eq("home_id", deleteProfile.current_home_id)
    .select("id");

  if (error) {
    return { status: "error", message: "Erro ao excluir tarefa. Tente novamente." };
  }
  if (!deleted || deleted.length !== 1) {
    return { status: "error", message: "Não foi possível excluir. A tarefa mudou." };
  }

  await trackEvent(userId, deleteProfile.current_home_id, "task_deleted");
  revalidatePath("/rotina");
  revalidatePath("/rotina/ocorrencia/[id]", "page");
  revalidatePath("/rotina/calendario");
  revalidatePath("/rotina/historico");
  revalidatePath("/inicio");
  revalidatePath("/casa");
  return { status: "success", message: "Tarefa excluída." };
}

// ---------------------------------------------------------------------------
// claimOccurrence / unclaimOccurrence
// ---------------------------------------------------------------------------

export async function claimOccurrence(_: FormState, fd: FormData): Promise<FormState> {
  await requireUser();
  const supabase = await createClient();

  const occurrenceId = textField(fd, "occurrence_id");
  if (!occurrenceId) return { status: "error", message: "ID inválido." };

  // Atômico: só assume se ainda estiver pendente e livre (duas pessoas não assumem ao mesmo tempo).
  const { data, error } = await supabase.rpc("claim_task_occurrence", { p_occurrence_id: occurrenceId });
  if (error || !data) return { status: "error", message: "Erro ao atribuir tarefa. Tente novamente." };

  switch ((data as { result?: string }).result) {
    case "claimed":
      break;
    case "not_pending":
      return { status: "error", message: "Ocorrência não está pendente." };
    case "already_assigned":
      return { status: "error", message: "Já atribuída a outro membro." };
    case "not_found":
      return { status: "error", message: "Ocorrência não encontrada." };
    default:
      return { status: "error", message: "Erro ao atribuir tarefa. Tente novamente." };
  }

  revalidatePath("/rotina");
  revalidatePath("/rotina/ocorrencia/[id]", "page");
  return { status: "success", message: "" };
}

export async function unclaimOccurrence(_: FormState, fd: FormData): Promise<FormState> {
  await requireUser();
  const supabase = await createClient();

  const occurrenceId = textField(fd, "occurrence_id");
  if (!occurrenceId) return { status: "error", message: "ID inválido." };

  const { data, error } = await supabase.rpc("unclaim_task_occurrence", { p_occurrence_id: occurrenceId });
  if (error || !data) return { status: "error", message: "Erro ao liberar tarefa. Tente novamente." };

  switch ((data as { result?: string }).result) {
    case "released":
      break;
    case "not_yours":
      return { status: "error", message: "Esta tarefa não está atribuída a você." };
    case "not_found":
      return { status: "error", message: "Ocorrência não encontrada." };
    default:
      return { status: "error", message: "Erro ao liberar tarefa. Tente novamente." };
  }

  revalidatePath("/rotina");
  revalidatePath("/rotina/ocorrencia/[id]", "page");
  return { status: "success", message: "" };
}

export async function updateOccurrenceNotes(
  _: FormState,
  fd: FormData,
): Promise<FormState> {
  await requireUser();
  const supabase = await createClient();

  const occurrenceId = textField(fd, "occurrence_id");
  if (!occurrenceId) return { status: "error", message: "ID inválido." };

  const notes = (textField(fd, "notes") ?? "").trim() || null;
  if (notes !== null && notes.length > 2000) {
    return { status: "error", message: "Nota muito longa (máx. 2000 caracteres)." };
  }

  const { data, error } = await supabase.rpc("update_occurrence_notes", {
    p_occurrence_id: occurrenceId,
    p_notes: notes,
  } as never);
  if (error || !data) return { status: "error", message: "Erro ao salvar nota." };

  switch ((data as { result?: string }).result) {
    case "saved":
      break;
    case "forbidden":
      return { status: "error", message: "Sem permissão." };
    case "forbidden_room":
      return { status: "error", message: "Sem acesso a este cômodo." };
    case "too_long":
      return { status: "error", message: "Nota muito longa (máx. 2000 caracteres)." };
    case "not_found":
      return { status: "error", message: "Ocorrência não encontrada." };
    default:
      return { status: "error", message: "Erro ao salvar nota." };
  }

  revalidatePath("/rotina");
  revalidatePath("/rotina/ocorrencia/[id]", "page");
  revalidatePath("/rotina/historico");
  return { status: "success", message: "Nota salva." };
}

/**
 * Define quem faz ESTA ocorrência (só esta vez). `assigned_to` vazio = compartilhada.
 * Quem gerencia tarefas atribui a qualquer morador; os demais só a si mesmos ou liberam a própria.
 */
export async function assignOccurrence(_: FormState, fd: FormData): Promise<FormState> {
  await requireUser();
  const supabase = await createClient();

  const occurrenceId = textField(fd, "occurrence_id");
  const target = textField(fd, "assigned_to") || null;
  if (!occurrenceId) return { status: "error", message: "ID inválido." };
  if (target && !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(target)) {
    return { status: "error", message: "Morador não encontrado nesta casa." };
  }

  const { data, error } = await supabase.rpc("assign_task_occurrence", {
    p_occurrence_id: occurrenceId,
    p_assigned_to: target,
  } as never);
  if (error || !data) return { status: "error", message: "Erro ao trocar o responsável. Tente novamente." };

  switch ((data as { result?: string }).result) {
    case "unchanged":
      return { status: "success", message: "" };
    case "assigned":
      break;
    case "not_pending":
      return { status: "error", message: "Só dá para trocar o responsável de uma tarefa pendente." };
    case "forbidden":
      return { status: "error", message: "Sem permissão para atribuir tarefas a outros moradores." };
    case "member_not_found":
      return { status: "error", message: "Morador não encontrado nesta casa." };
    case "not_found":
      return { status: "error", message: "Ocorrência não encontrada." };
    default:
      return { status: "error", message: "Erro ao trocar o responsável. Tente novamente." };
  }

  revalidatePath("/rotina");
  revalidatePath("/rotina/ocorrencia/[id]", "page");
  revalidatePath("/inicio");
  return { status: "success", message: "" };
}
