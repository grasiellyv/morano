"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import { toast } from "sonner";
import { Archive, ClipboardList, Pause, X } from "lucide-react";
import {
  archiveTask,
  deleteTask,
  skipOccurrence,
  unarchiveTask,
  undoSkipOccurrence,
} from "@/features/tasks/actions";
import { toastUndo } from "@/components/feedback/toast-undo";
import { initialFormState } from "@/features/auth/form-state";
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Pill } from "@/components/ui/pill";
import { Tile } from "@/components/ui/tile";
import type { OccurrenceWithTask } from "@/features/tasks/queries";
import type { RotationInfo } from "@/features/tasks/queries-rotations";
import { FREQUENCY_SHORT, firstName, formatShortDate, formatTime } from "@/features/tasks/rotina-format";
import { ChecklistList, checklistProgress } from "@/features/tasks/components/checklist-list";
import { TaskSheetConfirm } from "@/features/tasks/components/task-sheet-confirm";

export { TaskSheetConfirm };

type StatusChange = (id: string, status: "completed" | "pending" | "skipped" | null) => void;

type TaskSheetProps = {
  occurrence: OccurrenceWithTask;
  today: string;
  userId?: string;
  /** `bypass || can_manage_tasks`: Descontinuar, Excluir, Editar e editar subtarefas. */
  canManage: boolean;
  homeMembers?: Array<{ id: string; name: string | null }>;
  rooms?: Array<{ id: string; name: string }>;
  rotationInfo?: RotationInfo;
  /** Mesmo contrato do `TaskOccurrenceRow`: status otimista; `null` = volta ao que veio do servidor. */
  onStatusChange?: StatusChange;
  /** Vira `<SheetTrigger asChild>`. */
  trigger: React.ReactElement;
};

type View = "task" | "discontinue" | "delete";

function formData(entries: Record<string, string>) {
  const fd = new FormData();
  for (const [k, v] of Object.entries(entries)) fd.set(k, v);
  return fd;
}

/**
 * Folha da tarefa: ponto único de ações rápidas sobre uma ocorrência
 * (subtarefas · pular · descontinuar · excluir). Visual: `TaskSheet` de `task-sheet.jsx`.
 */
export function TaskSheet({
  occurrence,
  today,
  userId,
  canManage,
  homeMembers,
  rooms,
  rotationInfo,
  onStatusChange,
  trigger,
}: TaskSheetProps) {
  const [open, setOpen] = useState(false);
  const [view, setView] = useState<View>("task");
  const [isPending, startTransition] = useTransition();
  // Trava síncrona contra clique duplo: `isPending` só chega na próxima renderização.
  const busy = useRef(false);
  // Foco: ao voltar da confirmação, devolve ao botão que a abriu.
  const discontinueRef = useRef<HTMLButtonElement>(null);
  const deleteRef = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef<"discontinue" | "delete" | null>(null);
  useEffect(() => {
    if (view !== "task" || !returnFocus.current) return;
    (returnFocus.current === "discontinue" ? discontinueRef : deleteRef).current?.focus();
    returnFocus.current = null;
  }, [view]);

  const task = occurrence.task;
  const title = task.title;
  const occId = occurrence.id;
  const isCompleted = occurrence.status === "completed";
  const isSkipped = occurrence.status === "skipped";
  const canSkip = !isCompleted && !isSkipped;
  const isOverdue = canSkip && occurrence.scheduled_for < today;
  const roomName = rooms?.find((r) => r.id === task.room_id)?.name ?? null;
  const freq = task.routine?.frequency_type;
  const time = formatTime(task.due_time);

  // Responsável: mesma regra do TaskOccurrenceRow.
  const assignedMember =
    occurrence.assigned_to && homeMembers ? (homeMembers.find((m) => m.id === occurrence.assigned_to) ?? null) : null;
  const who =
    !!userId && occurrence.assigned_to === userId
      ? "Você"
      : assignedMember
        ? firstName(assignedMember.name)
        : rotationInfo?.currentMemberName
          ? firstName(rotationInfo.currentMemberName)
          : "Compartilhada";

  const checklist = task.checklist ?? [];
  const cl = checklistProgress(checklist, occurrence.checklist_states);
  // add/remove item exigem can_manage_tasks (actions-checklist.ts); marcar feito/pulado vale para qualquer morador.
  const checklistEditable = canManage && !isCompleted;
  const showChecklist = checklist.length > 0 || checklistEditable;

  function handleOpenChange(next: boolean) {
    setOpen(next);
    if (!next) setView("task");
  }

  function close() {
    setOpen(false);
    setView("task");
  }

  function claim() {
    if (busy.current) return false;
    busy.current = true;
    return true;
  }

  async function undoSkip() {
    // `toastUndo` não aguarda nem trata erro: este handler nunca rejeita.
    onStatusChange?.(occId, "pending");
    try {
      const res = await undoSkipOccurrence(initialFormState, formData({ occurrence_id: occId, no_refresh: "1" }));
      if (res.status === "error") {
        onStatusChange?.(occId, "skipped");
        toast.error(res.message ?? "Não foi possível desfazer. Tente novamente.");
      }
    } catch {
      onStatusChange?.(occId, "skipped");
      toast.error("Não foi possível desfazer. Verifique a conexão e tente novamente.");
    }
  }

  function handleSkip() {
    if (!claim()) return;
    // Fora da transição: setState dentro de uma action assíncrona só aparece quando ela termina.
    onStatusChange?.(occId, "skipped");
    close();
    startTransition(async () => {
      try {
        const res = await skipOccurrence(initialFormState, formData({ occurrence_id: occId, no_refresh: "1" }));
        if (res.status === "error") {
          onStatusChange?.(occId, null);
          toast.error(res.message ?? "Não foi possível pular. Tente novamente.");
          return;
        }
        toastUndo(`“${title}” foi pulada. Não vira atraso.`, { icon: "pause", onUndo: undoSkip });
      } catch {
        onStatusChange?.(occId, null);
        toast.error("Não foi possível pular. Verifique a conexão e tente novamente.");
      } finally {
        busy.current = false;
      }
    });
  }

  async function undoDiscontinue() {
    try {
      const res = await unarchiveTask(initialFormState, formData({ id: task.id }));
      if (res.status === "error") toast.error(res.message ?? "Não foi possível reativar. Tente novamente.");
    } catch {
      toast.error("Não foi possível reativar. Verifique a conexão e tente novamente.");
    }
  }

  function handleConfirm(kind: "discontinue" | "delete") {
    if (!claim()) return;
    startTransition(async () => {
      try {
        const action = kind === "discontinue" ? archiveTask : deleteTask;
        const res = await action(initialFormState, formData({ id: task.id }));
        if (res.status === "error") {
          toast.error(res.message ?? "Não foi possível concluir a ação. Tente novamente.");
          return;
        }
        close();
        if (kind === "discontinue") {
          toastUndo(`“${title}” descontinuada. O histórico fica guardado.`, { icon: "archive", onUndo: undoDiscontinue });
        } else {
          // Excluir não tem desfazer.
          toast.success(`“${title}” foi excluída da casa.`);
        }
      } catch {
        toast.error("Falha de conexão. Verifique a internet e tente novamente.");
      } finally {
        busy.current = false;
      }
    });
  }

  const statusPill = isCompleted ? (
    <Pill tone="mint" dot>feita</Pill>
  ) : isSkipped ? (
    <Pill>pulada</Pill>
  ) : isOverdue ? (
    <Pill tone="peach" dot>atrasada desde {formatShortDate(occurrence.scheduled_for)}</Pill>
  ) : occurrence.scheduled_for === today ? (
    <Pill tone="peach" dot>hoje</Pill>
  ) : (
    <Pill tone="lilac">{formatShortDate(occurrence.scheduled_for)}</Pill>
  );

  const recurrence = freq ? FREQUENCY_SHORT[freq] : null;

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetTrigger asChild>{trigger}</SheetTrigger>
      <SheetContent aria-describedby={undefined}>
        {view !== "task" ? (
          <>
            <SheetTitle className="sr-only">{title}</SheetTitle>
            <TaskSheetConfirm
              kind={view}
              title={title}
              subtaskCount={checklist.length}
              pending={isPending}
              onBack={() => {
                returnFocus.current = view;
                setView("task");
              }}
              onConfirm={() => handleConfirm(view)}
            />
          </>
        ) : (
          <>
            <div className="spread" style={{ marginBottom: 14, alignItems: "flex-start" }}>
              <div className="row g10" style={{ minWidth: 0 }}>
                <Tile tone="lilac" aria-hidden>
                  <ClipboardList size={18} strokeWidth={2} />
                </Tile>
                <div style={{ minWidth: 0 }}>
                  <p
                    className="eyebrow"
                    style={{ marginBottom: 4, lineHeight: 1.2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}
                  >
                    {roomName ?? "tarefa"}
                  </p>
                  {recurrence ? (
                    <p className="tiny" style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                      {recurrence}
                      {rotationInfo ? ` · rodízio ${rotationInfo.name}` : null}
                    </p>
                  ) : null}
                </div>
              </div>
              <SheetClose asChild>
                <Button type="button" variant="ghost" size="icon-sm" aria-label="Fechar">
                  <X size={16} strokeWidth={2.2} />
                </Button>
              </SheetClose>
            </div>

            <SheetTitle className="h2" style={{ marginBottom: 10, overflowWrap: "anywhere" }}>
              {title}
            </SheetTitle>

            <div className="row g6" style={{ marginBottom: 14, flexWrap: "wrap" }}>
              {statusPill}
              {time ? <Pill tone="lilac">{time}</Pill> : null}
              <Pill>{who}</Pill>
            </div>

            {showChecklist ? (
              <section aria-label="Subtarefas" style={{ marginBottom: 12 }}>
                <div className="spread" style={{ marginBottom: 6 }}>
                  <p className="eyebrow">subtarefas</p>
                  {checklist.length ? (
                    <span className="tiny mono" style={{ fontSize: 10 }}>
                      {cl.done}/{cl.total}
                    </span>
                  ) : null}
                </div>
                {checklist.length ? (
                  <div className="bar" style={{ marginBottom: 4 }} aria-hidden>
                    <i style={{ width: `${cl.total ? (cl.done / cl.total) * 100 : 0}%` }} />
                  </div>
                ) : null}
                <ChecklistList
                  occurrenceId={occId}
                  taskId={task.id}
                  items={checklist}
                  states={occurrence.checklist_states ?? []}
                  editable={checklistEditable}
                  disabled={isCompleted}
                  size="compact"
                />
              </section>
            ) : null}

            {canSkip || canManage ? (
              <div className="acts">
                {canSkip ? (
                  <button type="button" onClick={handleSkip} disabled={isPending}>
                    <Pause size={11} strokeWidth={2.2} aria-hidden /> Pular
                  </button>
                ) : null}
                {canManage ? (
                  <>
                    <button ref={discontinueRef} type="button" onClick={() => setView("discontinue")} disabled={isPending}>
                      <Archive size={11} strokeWidth={2.2} aria-hidden /> Descontinuar
                    </button>
                    <button ref={deleteRef} type="button" className="danger" onClick={() => setView("delete")} disabled={isPending}>
                      <X size={11} strokeWidth={2.4} aria-hidden /> Excluir
                    </button>
                  </>
                ) : null}
              </div>
            ) : null}

            {/* Task 9: <TaskSheetMore /> (Eu pego/Liberar, Adiar, Como fazer, Nota) entra aqui, abaixo de `.acts`. */}

            <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 2 }}>
              {canManage ? (
                <Button asChild variant="outline" className="btn-block" style={{ height: 44 }}>
                  <Link href={`/rotina/tarefas/${task.id}/editar`}>Editar tarefa</Link>
                </Button>
              ) : null}
              <Button asChild variant="ghost" className="btn-block" style={{ height: 42, fontSize: 12 }}>
                <Link href={`/rotina/ocorrencia/${occId}`}>Abrir tarefa completa</Link>
              </Button>
            </div>
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
