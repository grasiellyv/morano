import { z } from "zod";

/** Tarefas provisórias de um evento (afazeres que só fazem sentido até o evento acontecer). */
export const EVENT_TASK_STATUSES = ["pendente", "andamento", "feito"] as const;
export type EventTaskStatus = (typeof EVENT_TASK_STATUSES)[number];

export const MAX_EVENT_TASKS = 30;

export type EventTask = {
  id: string;
  event_id: string;
  title: string;
  status: EventTaskStatus;
  created_at: string;
};

export const EVENT_TASK_STATUS_LABEL: Record<EventTaskStatus, string> = {
  pendente: "A fazer",
  andamento: "Fazendo",
  feito: "Feito",
};

/** Um toque avança o estado: pendente → andamento → feito → pendente (ciclo fechado). */
export function nextEventTaskStatus(current: EventTaskStatus): EventTaskStatus {
  const i = EVENT_TASK_STATUSES.indexOf(current);
  return EVENT_TASK_STATUSES[(i + 1) % EVENT_TASK_STATUSES.length]!;
}

export const addEventTaskSchema = z.object({
  event_id: z.uuid(),
  title: z.string().trim().min(1, { error: "Escreva a tarefa" }).max(200, { error: "Máximo de 200 caracteres" }),
});

export const eventTaskIdSchema = z.object({ id: z.uuid() });
