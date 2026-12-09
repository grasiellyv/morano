"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import {
  claimOccurrence,
  postponeOccurrence,
  unclaimOccurrence,
  updateOccurrenceNotes,
} from "@/features/tasks/actions";
import { initialFormState } from "@/features/auth/form-state";
import { Button } from "@/components/ui/button";
import type { OccurrenceWithTask } from "@/features/tasks/queries";

type Props = {
  occurrence: OccurrenceWithTask;
  today: string;
  userId?: string;
  isCompleted: boolean;
  /** `bypass || can_manage_tasks`: `Editar tarefa` (updateTask exige can_manage_tasks). */
  canManage: boolean;
};

/**
 * Linha secundária da TaskSheet: Eu pego/Liberar, Adiar, Como fazer, Nota, e os links Editar/Abrir.
 * Mesmos handlers do menu ⋯ do `TaskOccurrenceRow`. Claim/adiar/nota não usam `no_refresh`:
 * as actions revalidam /rotina, então a página se atualiza sozinha.
 */
export function TaskSheetMore({ occurrence, today, userId, isCompleted, canManage }: Props) {
  const [showPostpone, setShowPostpone] = useState(false);
  const [showInstructions, setShowInstructions] = useState(false);
  const [showNoteEditor, setShowNoteEditor] = useState(false);

  const [claimState, claimDispatch, claimPending] = useActionState(claimOccurrence, initialFormState);
  const [unclaimState, unclaimDispatch, unclaimPending] = useActionState(unclaimOccurrence, initialFormState);
  // Fecha o campo só depois do servidor aceitar (desmontar o <form> antes cancelaria o envio).
  const [postponeState, postponeDispatch, postponePending] = useActionState(
    async (prev: Awaited<ReturnType<typeof postponeOccurrence>>, fd: FormData) => {
      const res = await postponeOccurrence(prev, fd);
      if (res.status === "success") setShowPostpone(false);
      return res;
    },
    initialFormState,
  );
  const [notesState, notesDispatch, notesPending] = useActionState(
    async (prev: Awaited<ReturnType<typeof updateOccurrenceNotes>>, fd: FormData) => {
      const res = await updateOccurrenceNotes(prev, fd);
      if (res.status === "success") setShowNoteEditor(false);
      return res;
    },
    initialFormState,
  );

  const isSkipped = occurrence.status === "skipped";
  // Concluída ou pulada: não há o que pegar, liberar ou adiar.
  const canAct = !isCompleted && !isSkipped;
  const isMine = !!userId && occurrence.assigned_to === userId;
  const isShared = occurrence.assigned_to === null;
  const instructions = occurrence.task.instructions;

  const actionError =
    (claimState.status === "error" && claimState.message) ||
    (unclaimState.status === "error" && unclaimState.message) ||
    null;

  return (
    <div style={{ marginTop: 10, display: "flex", flexDirection: "column", gap: 8 }}>
      <div className="flex flex-wrap gap-2">
        {canAct && isShared ? (
          <form action={claimDispatch}>
            <input type="hidden" name="occurrence_id" value={occurrence.id} />
            <Button type="submit" variant="outline" size="sm" disabled={claimPending}>
              {claimPending ? "Aguarde…" : "Eu pego"}
            </Button>
          </form>
        ) : null}
        {canAct && isMine ? (
          <form action={unclaimDispatch}>
            <input type="hidden" name="occurrence_id" value={occurrence.id} />
            <Button type="submit" variant="outline" size="sm" disabled={unclaimPending}>
              Liberar para a casa
            </Button>
          </form>
        ) : null}
        {canAct && !showPostpone ? (
          <Button type="button" variant="outline" size="sm" onClick={() => setShowPostpone(true)}>
            Adiar
          </Button>
        ) : null}
        {instructions ? (
          <Button type="button" variant="outline" size="sm" onClick={() => setShowInstructions((v) => !v)}>
            {showInstructions ? "Ocultar instruções" : "Como fazer"}
          </Button>
        ) : null}
        {!showNoteEditor ? (
          <Button type="button" variant="outline" size="sm" onClick={() => setShowNoteEditor(true)}>
            {occurrence.notes ? "Editar nota" : "Adicionar nota"}
          </Button>
        ) : null}
      </div>

      {actionError ? <p className="text-xs text-destructive">{actionError}</p> : null}

      {showInstructions && instructions ? (
        <p style={{ fontSize: 12.5, color: "var(--muted-foreground)", whiteSpace: "pre-wrap", lineHeight: 1.5 }}>
          {instructions}
        </p>
      ) : null}

      {occurrence.notes && !showNoteEditor ? (
        <p style={{ fontSize: 12, color: "var(--muted-foreground)", fontStyle: "italic" }}>
          &ldquo;{occurrence.notes}&rdquo;
        </p>
      ) : null}

      {showNoteEditor ? (
        <form action={notesDispatch}>
          <input type="hidden" name="occurrence_id" value={occurrence.id} />
          <textarea
            name="notes"
            aria-label="Nota da ocorrência"
            defaultValue={occurrence.notes ?? ""}
            maxLength={2000}
            rows={2}
            autoFocus
            placeholder="Ex.: faltou sabão, comprar amanhã"
            className="w-full resize-none rounded-lg border border-input bg-background px-2 py-1 text-sm"
          />
          <div className="mt-1 flex flex-wrap items-center gap-2">
            <Button type="submit" size="sm" disabled={notesPending}>
              {notesPending ? "Salvando…" : "Salvar nota"}
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setShowNoteEditor(false)}>
              Cancelar
            </Button>
            {notesState.status === "error" ? (
              <span className="text-xs text-destructive">{notesState.message}</span>
            ) : null}
          </div>
        </form>
      ) : null}

      {canAct && showPostpone ? (
        <form action={postponeDispatch} className="flex flex-wrap items-center gap-2">
          <input type="hidden" name="occurrence_id" value={occurrence.id} />
          <input
            type="date"
            name="new_date"
            min={today}
            required
            aria-label="Nova data"
            className="rounded-lg border border-input bg-background px-2 py-1 text-sm"
          />
          <Button type="submit" size="sm" disabled={postponePending}>
            {postponePending ? "Adiando…" : "Adiar"}
          </Button>
          <Button type="button" variant="ghost" size="sm" onClick={() => setShowPostpone(false)}>
            Cancelar
          </Button>
          {postponeState.status === "error" ? (
            <span className="w-full text-xs text-destructive">
              {postponeState.fieldErrors?.new_date ?? postponeState.message}
            </span>
          ) : null}
        </form>
      ) : null}

      <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
        {canManage ? (
          <Button asChild variant="outline" className="btn-block" style={{ height: 44 }}>
            <Link href={`/rotina/tarefas/${occurrence.task.id}/editar`}>Editar tarefa</Link>
          </Button>
        ) : null}
        <Button asChild variant="ghost" className="btn-block" style={{ height: 42, fontSize: 12 }}>
          <Link href={`/rotina/ocorrencia/${occurrence.id}`}>Abrir tarefa completa</Link>
        </Button>
      </div>
    </div>
  );
}
