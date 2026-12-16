"use client";

import { ChevronDown, History } from "lucide-react";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { initialFormState } from "@/features/auth/form-state";
import { skipOccurrence } from "@/features/tasks/actions";
import type { OccurrenceWithTask } from "@/features/tasks/queries";

type StatusChange = (id: string, status: "pending" | "skipped" | null) => void;

/** Aviso recolhido das tarefas de dias anteriores, com "pular todas". As linhas vêm de quem usa. */
export function BacklogCard({
  items,
  onStatusChange,
  forceOpen = false,
  children,
}: {
  items: OccurrenceWithTask[];
  onStatusChange: StatusChange;
  /** Modo de seleção: as linhas precisam estar visíveis. */
  forceOpen?: boolean;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();
  if (items.length === 0) return null;

  const shown = open || forceOpen;
  const title = `${items.length} ${items.length === 1 ? "tarefa atrasada" : "tarefas atrasadas"}`;

  function skipAll() {
    const ids = items.map((o) => o.id);
    // Todas somem na hora; o que o servidor não pular volta.
    ids.forEach((id) => onStatusChange(id, "skipped"));
    startTransition(async () => {
      for (let i = 0; i < ids.length; i++) {
        const fd = new FormData();
        fd.set("occurrence_id", ids[i]!);
        fd.set("no_refresh", "1");
        let error: string | null = null;
        try {
          const res = await skipOccurrence(initialFormState, fd);
          if (res.status === "error") error = res.message ?? "Não foi possível pular. Tente novamente.";
        } catch {
          error = "Não foi possível pular. Verifique a conexão e tente novamente.";
        }
        if (error) {
          ids.slice(i).forEach((id) => onStatusChange(id, null));
          toast.error(error);
          // O servidor pode ter pulado antes da falha: relê para mostrar o estado real.
          router.refresh();
          return;
        }
      }
    });
  }

  return (
    <div className="backlog">
      <div className="backlog-h">
        <button type="button" className="backlog-toggle" onClick={() => setOpen((v) => !v)} aria-expanded={shown}>
          <span className="backlog-ico">
            <History size={14} aria-hidden />
          </span>
          <span className="grow">
            <span className="backlog-t">{title}</span>
            <span className="backlog-s">{shown ? "marque o que já fez ou pule" : "toque para ver"}</span>
          </span>
          <ChevronDown size={15} aria-hidden className={shown ? "rotate-180" : undefined} />
        </button>
        <button type="button" className="backlog-skip" onClick={skipAll} disabled={pending}>
          pular todas
        </button>
      </div>
      {shown ? <ul className="backlog-b">{children}</ul> : null}
    </div>
  );
}
