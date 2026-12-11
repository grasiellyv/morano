"use client";

import { useActionState, useRef } from "react";
import { toast } from "sonner";
import { addMaintenanceNote } from "@/features/manutencao/actions";
import { initialFormState, type FormState } from "@/features/auth/form-state";
import { Button } from "@/components/ui/button";

const textareaClass =
  "min-h-[72px] w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 resize-none";

type Props = {
  itemId: string;
};

export function AddNoteForm({ itemId }: Props) {
  const formRef = useRef<HTMLFormElement>(null);

  const wrappedAddNote = async (prev: FormState, fd: FormData): Promise<FormState> => {
    const result = await addMaintenanceNote(prev, fd);
    if (result.status === "success") {
      formRef.current?.reset();
      toast.success(result.message ?? "Nota adicionada.");
    } else if (result.status === "error") {
      toast.error(result.message ?? "Erro ao adicionar nota.");
    }
    return result;
  };

  const [state, dispatch, pending] = useActionState(wrappedAddNote, initialFormState);

  return (
    <form ref={formRef} action={dispatch} className="space-y-2">
      <input type="hidden" name="id" value={itemId} />
      <label htmlFor="maintenance-note" className="block text-xs text-muted-foreground">
        Nova nota
      </label>
      <textarea
        id="maintenance-note"
        name="note"
        required
        maxLength={2000}
        disabled={pending}
        placeholder="Escreva uma observação…"
        className={textareaClass}
        aria-invalid={!!state.fieldErrors?.note}
      />
      {state.fieldErrors?.note ? (
        <p className="text-xs text-destructive">{state.fieldErrors.note}</p>
      ) : null}
      {state.status === "error" && state.message && !state.fieldErrors?.note ? (
        <p className="text-xs text-destructive">{state.message}</p>
      ) : null}
      <Button type="submit" size="sm" disabled={pending}>
        {pending ? "Salvando…" : "Adicionar nota"}
      </Button>
    </form>
  );
}
