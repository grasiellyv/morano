"use client";

import { useActionState, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import type { CatalogTask } from "@/features/onboarding/catalog";
import {
  type FormState,
  initialFormState,
} from "@/features/auth/form-state";
import { useValidatedSubmit } from "@/features/auth/components/use-validated-submit";
import { FormFeedback, SubmitButton } from "@/features/auth/components/form-parts";
import { OnboardingStepper } from "@/features/onboarding/components/onboarding-stepper";

type FrequencyType = "daily" | "weekly" | "biweekly" | "monthly";

const FREQ_LABELS: Record<FrequencyType, string> = {
  daily: "Diária",
  weekly: "Semanal",
  biweekly: "Quinzenal",
  monthly: "Mensal",
};

type TaskState = {
  include: boolean;
  title: string;
  frequency_type: FrequencyType;
};

// Schema mínimo client-side — validação real é feita pelo servidor
const tasksClientSchema = z.object({
  tasks: z.string().min(1),
});
type TasksClientValues = z.infer<typeof tasksClientSchema>;

type Props = {
  tasks: CatalogTask[];
  formAction: (_: FormState, formData: FormData) => Promise<FormState>;
};

export function TaskReviewList({ tasks, formAction }: Props) {
  const [state, dispatch, pending] = useActionState(formAction, initialFormState);

  const form = useForm<TasksClientValues>({
    resolver: zodResolver(tasksClientSchema),
    defaultValues: {
      tasks: JSON.stringify(
        tasks.map((t) => ({
          id: t.id,
          include: true,
          title: t.title,
          frequency_type: t.frequency_type,
        })),
      ),
    },
  });

  const { formRef, onSubmit } = useValidatedSubmit(form, dispatch);

  const [taskStates, setTaskStates] = useState<Map<string, TaskState>>(() => {
    const map = new Map<string, TaskState>();
    for (const t of tasks) {
      map.set(t.id, {
        include: true,
        title: t.title,
        frequency_type: t.frequency_type,
      });
    }
    return map;
  });

  function updateTask(id: string, patch: Partial<TaskState>) {
    setTaskStates((prev) => {
      const current = prev.get(id);
      if (!current) return prev;
      const next = new Map(prev);
      next.set(id, { ...current, ...patch });
      return next;
    });
  }

  const includedEntries = tasks.filter((t) => taskStates.get(t.id)?.include);

  // Serializa todas as tarefas. Tarefas excluídas preservam o título original
  // para não falhar na validação server-side (title: min(1)).
  const tasksJSON = JSON.stringify(
    tasks.map((t) => {
      const s = taskStates.get(t.id);
      const isIncluded = s?.include ?? false;
      // Para excluídas: usa título original; para incluídas: fallback ao original se vazio
      const title = isIncluded
        ? (s?.title?.trim() || t.title)
        : t.title;
      return {
        id: t.id,
        include: isIncluded,
        title,
        frequency_type: s?.frequency_type ?? t.frequency_type,
      };
    }),
  );

  const noTasksSelected = includedEntries.length === 0;

  return (
    <form
      ref={formRef}
      action={dispatch}
      onSubmit={onSubmit}
      noValidate
      className="ob-form"
    >
      <div className="ob-body">
        <div>
          <OnboardingStepper step={4} />
          <div className="ob-head">
            <h1 className="h1">Sua rotina sugerida</h1>
            <p className="small">
              Revise as tarefas, ajuste ou remova o que não se aplicar.
            </p>
          </div>
        </div>

        <FormFeedback state={state} />

        <div className="ob-count">
          <span className="pill">
            {includedEntries.length} de {tasks.length}
          </span>
          <span className="small">tarefas selecionadas</span>
        </div>

        {/* Lista de tarefas */}
        <div className="card">
          {tasks.map((task) => {
            const s = taskStates.get(task.id);
            const include = s?.include ?? true;
            const title = s?.title ?? task.title;
            const frequencyType = s?.frequency_type ?? task.frequency_type;

            return (
              <div
                key={task.id}
                className="ob-task"
                data-included={include ? "true" : "false"}
              >
                {/* Checkbox include/exclude */}
                <label className="ob-task-toggle">
                  <input
                    type="checkbox"
                    id={`include-${task.id}`}
                    checked={include}
                    aria-label={`Incluir ${title.trim() || task.title}`}
                    onChange={(e) =>
                      updateTask(task.id, { include: e.target.checked })
                    }
                    className="ob-task-check"
                  />
                </label>

                <div className="ob-task-fields">
                  {/* Título editável */}
                  <input
                    type="text"
                    value={title}
                    disabled={!include}
                    onChange={(e) => updateTask(task.id, { title: e.target.value })}
                    aria-label="Título da tarefa"
                    className="ob-task-title"
                  />

                  {/* Frequência */}
                  <select
                    value={frequencyType}
                    disabled={!include}
                    onChange={(e) =>
                      updateTask(task.id, {
                        frequency_type: e.target.value as FrequencyType,
                      })
                    }
                    aria-label="Frequência"
                    className="ob-task-freq"
                  >
                    {(Object.keys(FREQ_LABELS) as FrequencyType[]).map((f) => (
                      <option key={f} value={f}>
                        {FREQ_LABELS[f]}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            );
          })}
        </div>

        {/* Campo oculto com JSON de todas as tarefas — sincronizado com taskStates */}
        <input
          type="hidden"
          {...form.register("tasks")}
          value={tasksJSON}
          readOnly
        />

        {noTasksSelected && (
          <p role="alert" className="field-error">
            Selecione ao menos uma tarefa para aprovar.
          </p>
        )}
      </div>

      <div className="ob-foot">
        <SubmitButton
          pending={pending}
          pendingLabel="Aprovando…"
          disabled={pending || noTasksSelected}
          className="btn-block"
        >
          Aprovar rotina
        </SubmitButton>
      </div>
    </form>
  );
}
