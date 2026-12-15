"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import { Check, Circle, CircleDot, Plus, X } from "lucide-react";
import {
  addEventTask,
  cycleEventTaskStatus,
  loadEventTasks,
  removeEventTask,
  type EventTaskResult,
} from "@/features/events/actions-tasks";
import { Button } from "@/components/ui/button";
import {
  EVENT_TASK_STATUS_LABEL,
  MAX_EVENT_TASKS,
  nextEventTaskStatus,
  type EventTask,
  type EventTaskStatus,
} from "@/features/events/event-tasks";

const STATUS_ICON: Record<EventTaskStatus, typeof Circle> = {
  pendente: Circle,
  andamento: CircleDot,
  feito: Check,
};

/**
 * Afazeres provisórios do evento ("comprar bolo", "montar mesa"). Vivem só até o evento
 * acontecer: excluir o evento leva as tarefas junto. Um toque no círculo avança o estado.
 */
export function EventTasksSection({ eventId }: { eventId: string }) {
  const [tasks, setTasks] = useState<EventTask[] | null>(null);
  const [title, setTitle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const inputRef = useRef<HTMLInputElement>(null);

  function apply(result: EventTaskResult) {
    if (result.ok) {
      setTasks(result.tasks);
      setError(null);
    } else {
      setError(result.message);
    }
  }

  useEffect(() => {
    let alive = true;
    void loadEventTasks(eventId).then((r) => {
      if (!alive) return;
      if (r.ok) setTasks(r.tasks);
      else {
        setTasks([]);
        setError(r.message);
      }
    });
    return () => {
      alive = false;
    };
  }, [eventId]);

  function add() {
    const value = title.trim();
    if (!value || pending) return;
    const fd = new FormData();
    fd.set("event_id", eventId);
    fd.set("title", value);
    startTransition(async () => {
      const r = await addEventTask(fd);
      apply(r);
      if (r.ok) {
        setTitle("");
        inputRef.current?.focus();
      }
    });
  }

  function cycle(id: string) {
    const fd = new FormData();
    fd.set("id", id);
    // Otimista: o círculo muda na hora; se o servidor recusar, volta ao que era.
    const before = tasks;
    setTasks((prev) => prev?.map((t) => (t.id === id ? { ...t, status: nextEventTaskStatus(t.status) } : t)) ?? prev);
    startTransition(async () => {
      const r = await cycleEventTaskStatus(fd);
      if (!r.ok) setTasks(before);
      apply(r);
    });
  }

  function remove(id: string) {
    const fd = new FormData();
    fd.set("id", id);
    startTransition(async () => apply(await removeEventTask(fd)));
  }

  const list = tasks ?? [];
  const full = list.length >= MAX_EVENT_TASKS;
  const done = list.filter((t) => t.status === "feito").length;

  return (
    <section className="ev-tasks" aria-labelledby={`ev-tasks-title-${eventId}`}>
      <div className="ev-tasks-head">
        <h4 id={`ev-tasks-title-${eventId}`} className="ev-items-subtitle">
          Tarefas do evento
        </h4>
        {list.length > 0 ? (
          <span className="tiny">
            {done} de {list.length} feitas
          </span>
        ) : null}
      </div>

      {tasks === null ? <p className="tiny">Carregando…</p> : null}

      {list.length > 0 ? (
        <ul className="ev-tasks-list">
          {list.map((t) => {
            const Icon = STATUS_ICON[t.status];
            return (
              <li key={t.id} className="ev-task-row" data-status={t.status}>
                <button
                  type="button"
                  className="ev-task-state"
                  onClick={() => cycle(t.id)}
                  aria-label={`${t.title}: ${EVENT_TASK_STATUS_LABEL[t.status]}. Tocar para avançar.`}
                >
                  <Icon size={18} strokeWidth={1.75} aria-hidden />
                </button>
                <span className="ev-task-title">{t.title}</span>
                <span className="ev-task-badge">{EVENT_TASK_STATUS_LABEL[t.status]}</span>
                <button
                  type="button"
                  className="ev-rm"
                  onClick={() => remove(t.id)}
                  aria-label={`Remover tarefa ${t.title}`}
                >
                  <X size={14} strokeWidth={1.75} aria-hidden />
                </button>
              </li>
            );
          })}
        </ul>
      ) : null}

      {/* Sem <form>: este bloco fica ao lado do formulário do evento, e Enter aqui só adiciona a tarefa. */}
      <div className="ev-task-add">
        <input
          ref={inputRef}
          type="text"
          value={title}
          maxLength={200}
          disabled={full}
          placeholder={full ? "Limite de tarefas atingido" : "Nova tarefa, ex.: montar a mesa"}
          aria-label="Nova tarefa do evento"
          className="field-input"
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              add();
            }
          }}
        />
        <Button
          type="button"
          variant="add"
          size="xs"
          onClick={add}
          disabled={pending || full || !title.trim()}
          aria-label="Adicionar tarefa"
        >
          <Plus size={16} strokeWidth={1.75} aria-hidden />
        </Button>
      </div>

      {error ? (
        <p role="alert" className="field-error">
          {error}
        </p>
      ) : null}
    </section>
  );
}
