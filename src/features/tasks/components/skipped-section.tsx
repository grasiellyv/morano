"use client";

import { Pause } from "lucide-react";
import { useTransition } from "react";
import { toast } from "sonner";
import { initialFormState } from "@/features/auth/form-state";
import { undoSkipOccurrence } from "@/features/tasks/actions";
import type { OccurrenceWithTask } from "@/features/tasks/queries";

type StatusChange = (id: string, status: "pending" | "skipped" | null) => void;

/** Tarefas puladas do dia, com "retomar". */
export function SkippedSection({
  title,
  items,
  onStatusChange,
}: {
  title: string;
  items: OccurrenceWithTask[];
  onStatusChange: StatusChange;
}) {
  const [pending, startTransition] = useTransition();
  if (items.length === 0) return null;

  function resume(id: string) {
    onStatusChange(id, "pending");
    startTransition(async () => {
      const fd = new FormData();
      fd.set("occurrence_id", id);
      fd.set("no_refresh", "1");
      try {
        const res = await undoSkipOccurrence(initialFormState, fd);
        if (res.status === "error") {
          onStatusChange(id, null);
          toast.error(res.message ?? "Não foi possível retomar. Tente novamente.");
        }
      } catch {
        onStatusChange(id, null);
        toast.error("Não foi possível retomar. Verifique a conexão e tente novamente.");
      }
    });
  }

  return (
    <section aria-labelledby="puladas-titulo">
      <div className="skipped-h">
        <h3 id="puladas-titulo" className="eyebrow">{title}</h3>
        <span className="tiny">{items.length}</span>
      </div>
      <ul className="bandlist">
        {items.map((o) => (
          <li key={o.id} className="skipped-row">
            <Pause size={14} aria-hidden />
            <span className="grow truncate">{o.task.title}</span>
            <button type="button" className="skipped-resume" disabled={pending} onClick={() => resume(o.id)} aria-label={`Retomar: ${o.task.title}`}>
              retomar
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
