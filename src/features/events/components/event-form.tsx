"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import type { Event } from "@/features/events/queries";
import { formatTime } from "@/features/tasks/rotina-format";
import {
  type FormState,
  initialFormState,
} from "@/features/auth/form-state";
import { ConfirmDialog } from "@/components/feedback/confirm-dialog";
import { toast } from "sonner";
import { EventItemsField } from "@/features/events/components/event-items-field";
import { EventTasksSection } from "@/features/events/components/event-tasks-section";
import { pendingCountText, type LinkedEventItem } from "@/features/events/event-items";

// 4 tipos que mapeiam para valores de event_type no banco
const EVENT_TYPES: Array<{ value: Event["event_type"]; label: string }> = [
  { value: "aniversario", label: "Aniversário" },
  { value: "jantar", label: "Festa" },
  { value: "visita", label: "Compromisso" },
  { value: "outros", label: "Outros" },
];

// Map any existing event_type to the closest tile value
function normalizeType(t: Event["event_type"] | undefined): Event["event_type"] {
  if (!t) return "outros";
  if (t === "aniversario" || t === "jantar" || t === "visita" || t === "outros") return t;
  if (t === "consulta_medica") return "visita";
  if (t === "viagem" || t === "feriado") return "visita";
  if (t === "manutencao") return "outros";
  return "outros";
}

type Props = {
  mode: "create" | "edit";
  initialValues?: Partial<Event>;
  createAction?: (_: FormState, fd: FormData) => Promise<FormState>;
  updateAction?: (_: FormState, fd: FormData) => Promise<FormState>;
  deleteAction?: (_: FormState, fd: FormData) => Promise<FormState>;
  onSuccess?: () => void;
  /** Quem tem permissão de Compras vê a seção de itens; os demais não (em vez de preencher e falhar). */
  canAddItems?: boolean;
  /** Itens que o evento já pôs na lista de compras (edição). */
  linkedItems?: LinkedEventItem[];
  /** Remove um item vinculado (do evento e da lista de compras). */
  removeItemAction?: (_: FormState, fd: FormData) => Promise<FormState>;
  /** false = sem permissão de Compras. */
  canRemoveItems?: boolean;
};

const noopAction = async (
  _prev: FormState,
  _fd: FormData,
): Promise<FormState> => ({ status: "idle" });

export function EventForm({
  mode,
  initialValues,
  createAction,
  updateAction,
  deleteAction,
  onSuccess,
  canAddItems = false,
  linkedItems = [],
  removeItemAction,
  canRemoveItems = true,
}: Props) {
  const mainAction =
    mode === "create"
      ? (createAction ?? noopAction)
      : (updateAction ?? noopAction);

  // O formulário fecha no sucesso: avisos de itens que não entraram na lista vão por toast.
  // Trava de envio: duplo clique / Enter repetido não pode enfileirar um segundo envio
  // (o `pending` só vira verdadeiro depois de uma renderização).
  const submittingRef = useRef(false);
  const actionWithNotice = async (prev: FormState, fd: FormData): Promise<FormState> => {
    try {
      return await runMainAction(prev, fd);
    } finally {
      submittingRef.current = false;
    }
  };
  const runMainAction = async (prev: FormState, fd: FormData): Promise<FormState> => {
    const result = await mainAction(prev, fd);
    if (result.status === "success" && result.message && !/^Evento (criado|atualizado)\.$/.test(result.message)) {
      toast(result.message, { duration: 8000 });
    }
    return result;
  };
  const [state, dispatch, pending] = useActionState(actionWithNotice, initialFormState);
  const [deleteState, deleteDispatch, deletePending] = useActionState(
    deleteAction ?? noopAction,
    initialFormState,
  );
  const [selectedType, setSelectedType] = useState<Event["event_type"]>(
    normalizeType(initialValues?.event_type)
  );

  useEffect(() => {
    if (state.status === "success") onSuccess?.();
  }, [state.status, onSuccess]);

  useEffect(() => {
    if (deleteState.status === "success") onSuccess?.();
  }, [deleteState.status, onSuccess]);

  const errorProps = (field: string) =>
    state.fieldErrors?.[field]
      ? { "aria-invalid": true as const, "aria-describedby": `${field}-erro` }
      : {};
  const fieldError = (field: string) =>
    state.fieldErrors?.[field] ? (
      <p id={`${field}-erro`} className="field-error">
        {state.fieldErrors[field]}
      </p>
    ) : null;

  return (
    <>
      <form
        id="event-main-form"
        action={dispatch}
        className="ev-form"
        onSubmit={(e) => {
          if (submittingRef.current) e.preventDefault();
          else submittingRef.current = true;
        }}
      >
        {mode === "edit" && initialValues?.id ? (
          <input type="hidden" name="id" value={initialValues.id} />
        ) : null}

        <div className="field">
          <p id="event-type-label" className="field-label">
            Tipo
          </p>
          <input type="hidden" name="event_type" value={selectedType} />
          <div role="group" aria-labelledby="event-type-label" className="ev-types">
            {EVENT_TYPES.map((t) => (
              <button
                key={t.value}
                type="button"
                className="ev-type"
                aria-pressed={selectedType === t.value}
                onClick={() => setSelectedType(t.value)}
              >
                {t.label}
              </button>
            ))}
          </div>
          {fieldError("event_type")}
        </div>

        <div className="field">
          <label htmlFor="event-title" className="field-label">
            Nome
          </label>
          <input
            id="event-title"
            name="title"
            type="text"
            required
            defaultValue={initialValues?.title ?? ""}
            className="field-input"
            {...errorProps("title")}
          />
          {fieldError("title")}
        </div>

        <div className="ev-pair">
          <div className="field">
            <label htmlFor="event-start-date" className="field-label">
              Data de início
            </label>
            <input
              id="event-start-date"
              name="start_date"
              type="date"
              required
              defaultValue={initialValues?.start_date ?? ""}
              className="field-input"
              {...errorProps("start_date")}
            />
            {fieldError("start_date")}
          </div>
          <div className="field">
            <label htmlFor="event-start-time" className="field-label">
              Hora de início <span className="tiny">(opcional)</span>
            </label>
            <input
              id="event-start-time"
              name="start_time"
              type="time"
              defaultValue={formatTime(initialValues?.start_time) ?? ""}
              className="field-input"
              {...errorProps("start_time")}
            />
            {fieldError("start_time")}
          </div>
        </div>

        <div className="ev-pair">
          <div className="field">
            <label htmlFor="event-end-date" className="field-label">
              Data de fim <span className="tiny">(opcional)</span>
            </label>
            <input
              id="event-end-date"
              name="end_date"
              type="date"
              defaultValue={initialValues?.end_date ?? ""}
              className="field-input"
              {...errorProps("end_date")}
            />
            {fieldError("end_date")}
          </div>
          <div className="field">
            <label htmlFor="event-end-time" className="field-label">
              Hora de fim <span className="tiny">(opcional)</span>
            </label>
            <input
              id="event-end-time"
              name="end_time"
              type="time"
              defaultValue={formatTime(initialValues?.end_time) ?? ""}
              className="field-input"
              {...errorProps("end_time")}
            />
            {fieldError("end_time")}
          </div>
        </div>

        {canAddItems ? (
          <EventItemsField
            linked={linkedItems}
            error={state.fieldErrors?.items}
            removeAction={removeItemAction}
            canRemove={canRemoveItems}
            eventType={selectedType}
          />
        ) : null}

        <div className="field">
          <label htmlFor="event-description" className="field-label">
            Descrição <span className="tiny">(opcional)</span>
          </label>
          <textarea
            id="event-description"
            name="description"
            rows={3}
            defaultValue={initialValues?.description ?? ""}
            className="field-input"
            {...errorProps("description")}
          />
          {fieldError("description")}
        </div>

        {state.message ? (
          <p className={state.status === "error" ? "field-error" : "tiny"}>
            {state.message}
          </p>
        ) : null}
      </form>

      {mode === "edit" && initialValues?.id ? <EventTasksSection eventId={initialValues.id} /> : null}

      {deleteState.message && deleteState.status === "error" ? (
        <p className="field-error ev-delete-error">{deleteState.message}</p>
      ) : null}

      <div className="ev-foot">
        {mode === "edit" && initialValues?.id ? (
          <ConfirmDialog
            trigger={
              <button
                type="button"
                className="btn btn-sm btn-destructive"
                disabled={pending || deletePending}
              >
                Excluir
              </button>
            }
            title="Excluir evento"
            description={[
              `Excluir o evento "${initialValues.title ?? "este evento"}"?`,
              pendingCountText(linkedItems.filter((i) => !i.is_purchased).length),
            ].filter(Boolean).join(" ")}
            confirmLabel="Excluir"
            destructive
            onConfirm={() => {
              const fd = new FormData();
              fd.set("id", initialValues.id!);
              deleteDispatch(fd);
            }}
          />
        ) : null}
        <button
          type="submit"
          form="event-main-form"
          className="btn btn-sm btn-dark ev-submit"
          disabled={pending || deletePending}
        >
          {pending ? "Salvando…" : mode === "create" ? "Criar evento" : "Salvar"}
        </button>
      </div>
    </>
  );
}
