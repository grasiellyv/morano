import Link from "next/link";
import { Gouache } from "@/components/illustrations/gouache";
import { CompleteCircleButton } from "@/features/tasks/components/complete-circle-button";

export type NextTask = {
  id: string;
  title: string;
  /** Período ou horário, ex.: "Manhã" · "21h". */
  when: string;
  who: string | null;
  checklist: { done: number; total: number } | null;
  /** O que o leitor de tela ouve depois do título: prioridade, responsável, horário e checklist. */
  description?: string;
  /** Folha da tarefa; recebe o botão que a abre. */
  open: (trigger: React.ReactElement) => React.ReactNode;
};

/** "Hoje": as duas próximas tarefas em cartões grandes. */
export function NextTasks({ tasks }: { tasks: NextTask[] }) {
  return (
    <section aria-labelledby="hoje-titulo">
      <div className="sec-head">
        <h2 id="hoje-titulo">Hoje</h2>
        <Link href="/rotina">ver rotina</Link>
      </div>
      {tasks.length === 0 ? (
        <div className="next-empty">
          <p className="small">Nada pendente para hoje</p>
          <Link href="/rotina?novo=tarefa" className="link">criar tarefa</Link>
        </div>
      ) : (
        <div className="next-grid">
          {tasks.slice(0, 2).map((t, i) => (
            <div key={t.id} className="next-card">
              <span className="next-art">
                <Gouache name={i === 0 ? "sol" : "nuvem"} size={64} />
              </span>
              {t.open(
                <button type="button" className="next-open" aria-label={`Abrir tarefa: ${t.title}`} aria-describedby={t.description ? `next-desc-${t.id}` : `next-when-${t.id} next-meta-${t.id}`}>
                  <span id={`next-when-${t.id}`} className="pill" style={{ alignSelf: "flex-start", background: "rgba(255,255,255,.78)" }}>{t.when}</span>
                  <span>
                    <span className="next-title">{t.title}</span>
                    <span id={`next-meta-${t.id}`} className="next-meta">{t.who ?? "Compartilhada"}</span>
                  </span>
                  {t.description ? (
                    <span id={`next-desc-${t.id}`} className="sr-only">{t.description}</span>
                  ) : null}
                </button>,
              )}
              <div className="next-foot">
                <CompleteCircleButton occurrenceId={t.id} title={t.title} />
                {t.checklist ? (
                  <span className="next-meta">
                    <span className="sr-only">Checklist: </span>
                    {t.checklist.done}/{t.checklist.total}
                  </span>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
