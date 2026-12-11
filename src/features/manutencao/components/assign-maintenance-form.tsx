"use client";

import { useActionState } from "react";
import { toast } from "sonner";
import { assignMaintenanceItem } from "@/features/manutencao/actions";
import { initialFormState, type FormState } from "@/features/auth/form-state";
import { Button } from "@/components/ui/button";

const selectClass =
  "h-9 w-full rounded-lg border border-input bg-background px-2 py-1 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50";

type Props = {
  itemId: string;
  currentAssignedTo: string | null;
  members: Array<{ user_id: string; full_name: string | null }>;
};

export function AssignMaintenanceForm({ itemId, currentAssignedTo, members }: Props) {
  const wrappedAssign = async (prev: FormState, fd: FormData): Promise<FormState> => {
    const result = await assignMaintenanceItem(prev, fd);
    if (result.status === "error") {
      toast.error(result.message ?? "Erro ao atribuir responsável.");
    } else if (result.status === "success") {
      toast.success("Responsável atualizado.");
    }
    return result;
  };

  const [state, dispatch, pending] = useActionState(wrappedAssign, initialFormState);

  return (
    <form action={dispatch} className="flex flex-wrap items-center gap-2">
      <input type="hidden" name="id" value={itemId} />
      <select
        name="assigned_to"
        defaultValue={currentAssignedTo ?? ""}
        disabled={pending}
        aria-label="Responsável"
        className={`${selectClass} max-w-[220px]`}
      >
        <option value="">Ninguém definido</option>
        {members.map((m) => (
          <option key={m.user_id} value={m.user_id}>
            {m.full_name ?? "Sem nome"}
          </option>
        ))}
      </select>
      <Button type="submit" size="sm" variant="outline" disabled={pending}>
        {pending ? "Salvando…" : "Salvar"}
      </Button>
      {state.status === "error" && state.message ? (
        <p className="w-full text-xs text-destructive">{state.message}</p>
      ) : null}
    </form>
  );
}
