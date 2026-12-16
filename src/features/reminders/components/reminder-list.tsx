"use client";

import { useState, useTransition } from "react";
import { TZDate } from "@date-fns/tz";
import { format } from "date-fns";
import { BellRing, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { createReminder, deleteReminder, updateReminder } from "@/features/reminders/actions";
import type { Reminder } from "@/features/reminders/queries";
import { LEAD_OPTIONS, REPEATS, REPEAT_LABEL, type ReminderKind, type Repeat } from "@/features/reminders/schemas";
import { ConfirmDialog } from "@/components/feedback/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Task = { id: string; title: string };

const cardStyle = { background: "var(--card)", boxShadow: "var(--shadow)" };
const selectClass = "h-11 w-full rounded-lg border border-input bg-background px-3 text-sm";

function ReminderForm({
  reminder,
  tasks,
  timezone,
  onClose,
}: {
  reminder?: Reminder;
  tasks: Task[];
  timezone: string;
  onClose: () => void;
}) {
  const [title, setTitle] = useState(reminder?.title ?? "");
  const [when, setWhen] = useState(
    reminder ? format(new TZDate(reminder.dueAt, timezone), "yyyy-MM-dd'T'HH:mm") : "",
  );
  // "livre", "compromisso" ou o id de uma tarefa.
  const [target, setTarget] = useState(
    reminder ? (reminder.kind === "tarefa" && reminder.taskId ? reminder.taskId : reminder.kind === "compromisso" ? "compromisso" : "livre") : "livre",
  );
  const [lead, setLead] = useState(reminder?.leadMinutes ?? 0);
  const [repeat, setRepeat] = useState<Repeat>(reminder?.repeat ?? "nenhuma");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const isTask = target !== "livre" && target !== "compromisso";
    const kind: ReminderKind = isTask ? "tarefa" : (target as ReminderKind);
    const input = { title, kind, taskId: isTask ? target : null, dueLocal: when, leadMinutes: lead, repeat };
    startTransition(async () => {
      try {
        const res = reminder ? await updateReminder(reminder.id, input) : await createReminder(input);
        if (res.ok) onClose();
        else setError(res.message);
      } catch {
        setError("Sem conexão. Tente novamente.");
      }
    });
  }

  const leadOptions = LEAD_OPTIONS.some((o) => o.minutes === lead)
    ? LEAD_OPTIONS
    : [...LEAD_OPTIONS, { minutes: lead, label: `${lead} minutos antes` }];

  return (
    <form onSubmit={submit} className="space-y-3 rounded-[16px] border border-border p-4" style={cardStyle}>
      <h2 className="text-[15px] font-semibold">{reminder ? "Editar lembrete" : "Novo lembrete"}</h2>
      <label className="block">
        <span className="mb-2 block text-[12.5px] font-semibold">Do que lembrar</span>
        <Input value={title} onChange={(e) => setTitle(e.target.value)} required maxLength={200} placeholder="Ex.: Pagar o condomínio" disabled={pending} style={{ height: 44 }} />
      </label>
      <label className="block">
        <span className="mb-2 block text-[12.5px] font-semibold">Quando</span>
        <Input type="datetime-local" value={when} onChange={(e) => setWhen(e.target.value)} required disabled={pending} style={{ height: 44 }} />
      </label>
      <label className="block">
        <span className="mb-2 block text-[12.5px] font-semibold">Tipo</span>
        <select value={target} onChange={(e) => setTarget(e.target.value)} disabled={pending} className={selectClass}>
          <option value="livre">Livre</option>
          <option value="compromisso">Compromisso</option>
          {tasks.length ? (
            <optgroup label="De uma tarefa">
              {tasks.map((t) => (
                <option key={t.id} value={t.id}>{t.title}</option>
              ))}
            </optgroup>
          ) : null}
        </select>
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label className="block">
          <span className="mb-2 block text-[12.5px] font-semibold">Avisar</span>
          <select value={lead} onChange={(e) => setLead(Number(e.target.value))} disabled={pending} className={selectClass}>
            {leadOptions.map((o) => (
              <option key={o.minutes} value={o.minutes}>{o.label}</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-2 block text-[12.5px] font-semibold">Repetir</span>
          <select value={repeat} onChange={(e) => setRepeat(e.target.value as Repeat)} disabled={pending} className={selectClass}>
            {REPEATS.map((r) => (
              <option key={r} value={r}>{REPEAT_LABEL[r]}</option>
            ))}
          </select>
        </label>
      </div>
      {error ? <p role="alert" className="text-xs text-destructive">{error}</p> : null}
      <div className="flex gap-2">
        <Button type="submit" variant="add" disabled={pending} className="flex-1" style={{ height: 48 }}>
          {pending ? "Salvando…" : "Salvar lembrete"}
        </Button>
        <Button type="button" variant="ghost" disabled={pending} onClick={onClose} style={{ height: 48 }}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}

const iconButton = "flex size-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary";

export function ReminderList({
  reminders,
  tasks,
  timezone,
}: {
  reminders: Reminder[];
  tasks: Task[];
  timezone: string;
}) {
  // null = lista; "new" = criando; id = editando.
  const [open, setOpen] = useState<string | null>(null);
  const close = () => setOpen(null);

  if (open === "new") return <ReminderForm tasks={tasks} timezone={timezone} onClose={close} />;
  const editing = reminders.find((r) => r.id === open);
  if (editing) return <ReminderForm key={editing.id} reminder={editing} tasks={tasks} timezone={timezone} onClose={close} />;

  return (
    <div className="space-y-4">
      {reminders.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-[16px] border border-dashed border-border px-4 py-8 text-center" style={{ background: "var(--card)" }}>
          <BellRing size={28} aria-hidden className="text-muted-foreground" />
          <p className="text-[15px] font-semibold">Nenhum lembrete</p>
          <p className="text-[13px] text-muted-foreground">
            O aviso aparece no sino, dentro do app. Só você vê os seus lembretes.
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-border overflow-hidden rounded-[16px] border border-border" style={cardStyle}>
          {reminders.map((r) => (
            <li key={r.id} className="flex items-center gap-1 px-3.5 py-2" style={{ opacity: r.done ? 0.55 : 1 }}>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[14px] font-semibold">{r.title}</p>
                <p className="text-[12px] text-muted-foreground">
                  {format(new TZDate(r.dueAt, timezone), "dd/MM 'às' HH:mm")}
                  {r.repeat !== "nenhuma" ? ` · ${REPEAT_LABEL[r.repeat].toLowerCase()}` : ""}
                  {r.done ? " · já avisado" : ""}
                </p>
              </div>
              <button type="button" className={iconButton} aria-label={`Editar ${r.title}`} onClick={() => setOpen(r.id)}>
                <Pencil size={16} aria-hidden />
              </button>
              <ConfirmDialog
                trigger={
                  <button type="button" className={iconButton} aria-label={`Excluir ${r.title}`}>
                    <Trash2 size={16} aria-hidden />
                  </button>
                }
                title="Excluir lembrete"
                description={`Excluir "${r.title}"? Não dá para desfazer.`}
                confirmLabel="Excluir"
                destructive
                onConfirm={async () => {
                  const res = await deleteReminder(r.id);
                  if (!res.ok) toast.error(res.message);
                }}
              />
            </li>
          ))}
        </ul>
      )}
      <Button type="button" variant="add" onClick={() => setOpen("new")} className="w-full gap-2 text-[15px] font-semibold" style={{ height: 48 }}>
        <Plus size={18} aria-hidden />
        Novo lembrete
      </Button>
    </div>
  );
}
