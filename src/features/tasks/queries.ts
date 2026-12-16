import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { addDaysStr } from "@/lib/dates";
import { PRIORITY_ORDER } from "@/features/tasks/labels";

export type OccurrenceWithTask = {
  id: string;
  task_id: string;
  original_date: string;
  scheduled_for: string;
  status: "pending" | "completed" | "skipped" | "missed";
  completed_at: string | null;
  assigned_to: string | null;
  notes: string | null;
  task: {
    id: string;
    title: string;
    priority: "baixa" | "media" | "alta";
    is_essential: boolean;
    instructions: string | null;
    room_id: string | null;
    rotation_id: string | null;
    status: "active" | "paused" | "archived";
    description?: string | null;
    /** "HH:mm:ss" ou null (a qualquer hora). Opcional para compatibilidade com fixtures. */
    due_time?: string | null;
    /** Regra de recorrência (1:1 com a tarefa). */
    routine?: { frequency_type: FrequencyType } | null;
    /** Subtarefas da tarefa (valem para todas as ocorrências). */
    checklist?: ChecklistItem[];
  };
  /** O que foi feito/pulado nesta ocorrência. Sem linha = em aberto. */
  checklist_states?: ChecklistState[];
};

export type ChecklistItem = { id: string; title: string; position: number };
export type ChecklistState = { item_id: string; status: "done" | "skipped" };

export type FrequencyType = "once" | "daily" | "weekly" | "biweekly" | "monthly" | "custom";

const OCC_SELECT =
  "id, task_id, original_date, scheduled_for, status, completed_at, assigned_to, notes, task:tasks(id, title, description, priority, is_essential, instructions, room_id, rotation_id, status, due_time, routine:routines(frequency_type), checklist:task_checklist_items(id, title, position)), checklist_states:occurrence_checklist_states(item_id, status)";


/**
 * Marks all pending occurrences with scheduled_for < today as 'missed',
 * EXCEPT the most recent per task_id.
 * Idempotent: can be called multiple times without side effects.
 */
export async function markMissedOccurrences(
  supabase: SupabaseClient,
  homeId: string,
  today: string,
): Promise<void> {
  // In-memory approach: fetch pending occurrences before today and mark all but the most recent per task as missed
  const { data: pendingOld } = await supabase
    .from("task_occurrences")
    .select("id, task_id, scheduled_for")
    .eq("home_id", homeId)
    .eq("status", "pending")
    .lt("scheduled_for", today);

  if (!pendingOld || pendingOld.length === 0) return;

  // Keep only the most recent per task_id
  const mostRecentByTask = new Map<string, { id: string; scheduled_for: string }>();
  for (const row of pendingOld) {
    const existing = mostRecentByTask.get(row.task_id);
    if (!existing || row.scheduled_for > existing.scheduled_for) {
      mostRecentByTask.set(row.task_id, { id: row.id, scheduled_for: row.scheduled_for });
    }
  }

  const keepIds = new Set(Array.from(mostRecentByTask.values()).map((r) => r.id));
  const missedIds = pendingOld.map((r) => r.id).filter((id) => !keepIds.has(id));

  if (missedIds.length === 0) return;

  await supabase
    .from("task_occurrences")
    .update({ status: "missed" })
    .in("id", missedIds);
}

/**
 * Returns pending occurrences for today, sorted alta→media→baixa then by title.
 * Task must be active or paused.
 */
export async function getTodayOccurrences(
  supabase: SupabaseClient,
  homeId: string,
  today: string,
): Promise<OccurrenceWithTask[]> {
  const { data, error } = await supabase
    .from("task_occurrences")
    .select(
      OCC_SELECT,
    )
    .eq("home_id", homeId)
    .in("status", ["pending", "completed"])
    .eq("scheduled_for", today);

  if (error || !data) return [];

  const rows = (data as unknown as OccurrenceWithTask[]).filter(
    (r) => r.task.status === "active" || r.task.status === "paused",
  );

  rows.sort((a, b) => {
    const pa = PRIORITY_ORDER[a.task.priority] ?? 99;
    const pb = PRIORITY_ORDER[b.task.priority] ?? 99;
    if (pa !== pb) return pa - pb;
    return a.task.title.localeCompare(b.task.title);
  });

  return rows;
}

/**
 * A casa tem alguma tarefa (ativa ou pausada)? Decide entre "casa vazia" e "semana vazia".
 * Em caso de erro devolve true: uma falha passageira não deve mostrar "casa vazia" a quem tem tarefas.
 */
export async function hasAnyTask(supabase: SupabaseClient, homeId: string): Promise<boolean> {
  const { data, error } = await supabase
    .from("tasks")
    .select("id")
    .eq("home_id", homeId)
    .in("status", ["active", "paused"])
    .limit(1);
  if (error) return true;
  return (data?.length ?? 0) > 0;
}

/**
 * Returns pending overdue occurrences (scheduled_for < today).
 * After markMissedOccurrences, at most 1 per task.
 */
export async function getOverdueOccurrences(
  supabase: SupabaseClient,
  homeId: string,
  today: string,
): Promise<OccurrenceWithTask[]> {
  const { data, error } = await supabase
    .from("task_occurrences")
    .select(
      OCC_SELECT,
    )
    .eq("home_id", homeId)
    .eq("status", "pending")
    .lt("scheduled_for", today);

  if (error || !data) return [];

  const rows = (data as unknown as OccurrenceWithTask[]).filter(
    (r) => r.task.status === "active" || r.task.status === "paused",
  );

  rows.sort((a, b) => {
    const pa = PRIORITY_ORDER[a.task.priority] ?? 99;
    const pb = PRIORITY_ORDER[b.task.priority] ?? 99;
    if (pa !== pb) return pa - pb;
    return a.task.title.localeCompare(b.task.title);
  });

  return rows;
}

/**
 * Returns pending upcoming occurrences: scheduled_for between tomorrow and today+days (inclusive).
 * Default days=7.
 */
export async function getUpcomingOccurrences(
  supabase: SupabaseClient,
  homeId: string,
  today: string,
  days = 7,
): Promise<OccurrenceWithTask[]> {
  const tomorrow = addDaysStr(today, 1);
  const until = addDaysStr(today, days);

  const { data, error } = await supabase
    .from("task_occurrences")
    .select(
      OCC_SELECT,
    )
    .eq("home_id", homeId)
    .eq("status", "pending")
    .gte("scheduled_for", tomorrow)
    .lte("scheduled_for", until);

  if (error || !data) return [];

  const rows = (data as unknown as OccurrenceWithTask[]).filter(
    (r) => r.task.status === "active" || r.task.status === "paused",
  );

  rows.sort((a, b) => {
    if (a.scheduled_for < b.scheduled_for) return -1;
    if (a.scheduled_for > b.scheduled_for) return 1;
    const pa = PRIORITY_ORDER[a.task.priority] ?? 99;
    const pb = PRIORITY_ORDER[b.task.priority] ?? 99;
    if (pa !== pb) return pa - pb;
    return a.task.title.localeCompare(b.task.title);
  });

  return rows;
}

/**
 * Returns occurrence counts per day for a given month.
 * Includes pending, completed, skipped (NOT missed).
 */
export async function getOccurrencesForMonth(
  supabase: SupabaseClient,
  homeId: string,
  year: number,
  month: number, // 1-12
): Promise<{ date: string; pendingCount: number; completedCount: number }[]> {
  const monthStr = String(month).padStart(2, "0");
  const firstDay = `${year}-${monthStr}-01`;
  const nextMonthYear = month === 12 ? year + 1 : year;
  const nextMonthNum = month === 12 ? 1 : month + 1;
  const lastDay = addDaysStr(
    `${nextMonthYear}-${String(nextMonthNum).padStart(2, "0")}-01`,
    -1,
  );

  const { data, error } = await supabase
    .from("task_occurrences")
    .select("scheduled_for, status, task:tasks!inner(status)")
    .eq("home_id", homeId)
    .in("status", ["pending", "completed", "skipped"])
    .in("task.status", ["active", "paused"])
    .gte("scheduled_for", firstDay)
    .lte("scheduled_for", lastDay);

  if (error || !data) return [];

  const map = new Map<string, { pendingCount: number; completedCount: number }>();
  for (const row of data) {
    const date = row.scheduled_for as string;
    const status = row.status as string;
    const entry = map.get(date) ?? { pendingCount: 0, completedCount: 0 };
    if (status === "pending") entry.pendingCount++;
    else if (status === "completed") entry.completedCount++;
    map.set(date, entry);
  }

  return Array.from(map.entries()).map(([date, counts]) => ({ date, ...counts }));
}

/**
 * Returns all occurrences for a week (Sunday to Saturday).
 */
export async function getOccurrencesForWeek(
  supabase: SupabaseClient,
  homeId: string,
  weekStart: string, // "yyyy-MM-dd" Sunday
): Promise<OccurrenceWithTask[]> {
  const weekEnd = addDaysStr(weekStart, 6);

  const { data, error } = await supabase
    .from("task_occurrences")
    .select(
      OCC_SELECT,
    )
    .eq("home_id", homeId)
    .gte("scheduled_for", weekStart)
    .lte("scheduled_for", weekEnd);

  if (error || !data) return [];

  return (data as unknown as OccurrenceWithTask[]).filter(
    (r) => r.task.status === "active" || r.task.status === "paused",
  );
}

/**
 * Returns completed, skipped, and missed occurrences, ordered by scheduled_for DESC.
 * Includes archived tasks (no filter on tasks.status).
 */
export type OccurrenceWithRoom = OccurrenceWithTask & {
  task: OccurrenceWithTask["task"] & { room: { name: string } | null };
};

export async function getHistory(
  supabase: SupabaseClient,
  homeId: string,
  limit = 50,
  statusFilter?: "completed" | "skipped" | "missed",
  offset = 0,
): Promise<OccurrenceWithRoom[]> {
  let query = supabase
    .from("task_occurrences")
    .select(
      "id, task_id, original_date, scheduled_for, status, completed_at, assigned_to, notes, task:tasks(id, title, priority, is_essential, instructions, room_id, rotation_id, status, due_time, routine:routines(frequency_type), room:rooms(name))",
    )
    .eq("home_id", homeId)
    .order("scheduled_for", { ascending: false })
    .range(offset, offset + limit - 1);

  if (statusFilter) {
    query = query.eq("status", statusFilter);
  } else {
    query = query.in("status", ["completed", "skipped", "missed"]);
  }

  const { data, error } = await query;

  if (error || !data) return [];

  return data as unknown as OccurrenceWithRoom[];
}

export type TaskWithRoutine = {
  id: string;
  title: string;
  description: string | null;
  due_time: string | null;
  priority: "baixa" | "media" | "alta";
  is_essential: boolean;
  instructions: string | null;
  room_id: string | null;
  rotation_id: string | null;
  status: "active" | "paused" | "archived";
  routine: {
    frequency_type: "once" | "daily" | "weekly" | "biweekly" | "monthly" | "custom";
    interval_value: number;
    interval_unit: "day" | "week" | "month" | null;
    weekdays: number[];
    month_day: number | null;
    start_date: string;
    end_date: string | null;
  } | null;
};

export type TaskRow = {
  id: string;
  title: string;
  priority: "baixa" | "media" | "alta";
  is_essential: boolean;
  status: "active" | "paused";
  room_id: string | null;
  room: { name: string } | null;
  routine: {
    frequency_type: "once" | "daily" | "weekly" | "biweekly" | "monthly" | "custom";
    interval_value: number;
    interval_unit: "day" | "week" | "month" | null;
    weekdays: number[] | null;
  } | null;
};

export async function getActiveTasks(
  supabase: SupabaseClient,
  homeId: string,
): Promise<TaskRow[]> {
  const { data, error } = await supabase
    .from("tasks")
    .select("id, title, priority, is_essential, status, room_id, room:rooms(name), routine:routines(frequency_type, interval_value, interval_unit, weekdays)")
    .eq("home_id", homeId)
    .in("status", ["active", "paused"]);

  if (error || !data) return [];

  const rows = data as unknown as TaskRow[];
  rows.sort((a, b) => {
    if (a.is_essential !== b.is_essential) return a.is_essential ? -1 : 1;
    const pd = PRIORITY_ORDER[a.priority] - PRIORITY_ORDER[b.priority];
    if (pd !== 0) return pd;
    return a.title.localeCompare(b.title, "pt");
  });
  return rows;
}

export async function getTaskWithRoutine(
  supabase: SupabaseClient,
  taskId: string,
  homeId: string,
): Promise<TaskWithRoutine | null> {
  const { data, error } = await supabase
    .from("tasks")
    .select(
      "id, title, description, priority, is_essential, instructions, room_id, rotation_id, status, due_time, routine:routines(frequency_type, interval_value, interval_unit, weekdays, month_day, start_date, end_date)",
    )
    .eq("id", taskId)
    .eq("home_id", homeId)
    .maybeSingle();

  if (error || !data) return null;
  return data as unknown as TaskWithRoutine;
}


// ── Detalhe de uma ocorrência (tela da tarefa) ────────────────────────────────

export type OccurrenceDetail = OccurrenceWithTask & {
  task: OccurrenceWithTask["task"] & {
    description: string | null;
    room: { name: string } | null;
    routine: {
      frequency_type: FrequencyType;
      interval_value: number | null;
      interval_unit: "day" | "week" | "month" | null;
      weekdays: number[] | null;
      month_day: number | null;
      start_date: string;
      end_date: string | null;
    } | null;
    checklist: ChecklistItem[];
  };
  checklist_states: ChecklistState[];
};

export async function getOccurrenceDetail(
  supabase: SupabaseClient,
  occurrenceId: string,
  homeId: string,
): Promise<OccurrenceDetail | null> {
  const { data, error } = await supabase
    .from("task_occurrences")
    .select(
      "id, task_id, original_date, scheduled_for, status, completed_at, assigned_to, notes, task:tasks(id, title, description, priority, is_essential, instructions, room_id, rotation_id, status, due_time, room:rooms(name), routine:routines(frequency_type, interval_value, interval_unit, weekdays, month_day, start_date, end_date), checklist:task_checklist_items(id, title, position)), checklist_states:occurrence_checklist_states(item_id, status)",
    )
    .eq("id", occurrenceId)
    .eq("home_id", homeId)
    .maybeSingle();

  if (error || !data) return null;
  const detail = data as unknown as OccurrenceDetail;
  detail.task.checklist = [...(detail.task.checklist ?? [])].sort((a, b) => a.position - b.position);
  detail.checklist_states = detail.checklist_states ?? [];
  return detail;
}
