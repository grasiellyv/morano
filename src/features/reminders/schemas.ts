import { z } from "zod";

export const KINDS = ["tarefa", "compromisso", "livre"] as const;
export type ReminderKind = (typeof KINDS)[number];

export const REPEATS = ["nenhuma", "diario", "semanal", "mensal"] as const;
export type Repeat = (typeof REPEATS)[number];

export const REPEAT_LABEL: Record<Repeat, string> = {
  nenhuma: "Não repete",
  diario: "Todo dia",
  semanal: "Toda semana",
  mensal: "Todo mês",
};

export const LEAD_OPTIONS = [
  { minutes: 0, label: "Na hora" },
  { minutes: 15, label: "15 minutos antes" },
  { minutes: 60, label: "1 hora antes" },
  { minutes: 1440, label: "1 dia antes" },
];

export const reminderSchema = z
  .object({
    title: z.string().trim().min(1, "Escreva do que lembrar.").max(200, "Texto muito longo."),
    kind: z.enum(KINDS),
    taskId: z.uuid().nullable(),
    dueLocal: z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/, "Escolha a data e a hora."),
    leadMinutes: z.number().int().min(0).max(43200),
    repeat: z.enum(REPEATS),
  })
  .refine((v) => v.kind !== "tarefa" || v.taskId !== null, { message: "Escolha a tarefa do lembrete." });

export type ReminderInput = z.input<typeof reminderSchema>;
