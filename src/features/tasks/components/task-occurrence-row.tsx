"use client";

import { useActionState, useId } from "react";
import { completeOccurrence, undoComplete } from "@/features/tasks/actions";
import { toast } from "sonner";
import { initialFormState } from "@/features/auth/form-state";
import type { OccurrenceWithTask } from "@/features/tasks/queries";
import type { RotationInfo } from "@/features/tasks/queries-rotations";
import { FREQUENCY_SHORT, formatTime, formatShortDate, firstName } from "@/features/tasks/rotina-format";
import { checklistProgress } from "@/features/tasks/components/checklist-list";
import { AVATAR_PALETTE, getInitial } from "@/features/members/avatar-palette";
import { TaskSheet } from "@/features/tasks/components/task-sheet";

// ── Component ─────────────────────────────────────────────────────────────────

type Props = {
  occurrence: OccurrenceWithTask;
  today: string;
  userId?: string;
  rotationInfo?: RotationInfo;
  /** `bypass || can_manage_tasks`: repassado à TaskSheet (Descontinuar, Excluir, Editar). */
  canManage: boolean;
  /** Chamado quando a conclusão é confirmada pelo servidor (para o aviso "Desfazer"). */
  onCompleted?: (o: OccurrenceWithTask) => void;
  /**
   * Concluir/desfazer é otimista: a lista pai troca o status na hora ("completed"/"pending")
   * e volta ao que era (`null`) se o servidor recusar ou a rede falhar.
   */
  onStatusChange?: (id: string, status: "completed" | "pending" | "skipped" | null) => void;
  rooms?: Array<{ id: string; name: string }>;
  homeMembers?: Array<{ id: string; name: string | null }>;
  /**
   * Modo de seleção múltipla (visão Dia): troca a bolinha de concluir por uma caixa de seleção
   * e a linha toda passa a (de)selecionar em vez de abrir a folha. Só concluídas ficam de fora
   * (já concluídas não entram no "Concluir N"). Toque único sem seleção continua concluindo
   * direto, como antes.
   */
  selectionMode?: boolean;
  selected?: boolean;
  onToggleSelect?: (id: string) => void;
};

/**
 * Linha de tarefa da visão diária.
 * [ bolinha de concluir ] [ título / quem · horário · cômodo · recorrência · checklist ]
 * A área do título abre a `TaskSheet` (pular, adiar, nota, eu pego, descontinuar…).
 * Concluir afeta só esta ocorrência — a recorrência continua gerando as próximas.
 */
export function TaskOccurrenceRow({
  occurrence,
  today,
  userId,
  rotationInfo,
  canManage,
  onCompleted,
  onStatusChange,
  rooms,
  homeMembers,
  selectionMode = false,
  selected = false,
  onToggleSelect,
}: Props) {
  const roomName = rooms?.find((r) => r.id === occurrence.task.room_id)?.name ?? null;
  const assignedMember =
    occurrence.assigned_to && homeMembers
      ? (homeMembers.find((m) => m.id === occurrence.assigned_to) ?? null)
      : null;

  // Mesma cor por morador em todas as linhas (posição na lista da casa).
  const memberIndex = homeMembers?.findIndex((m) => m.id === occurrence.assigned_to) ?? -1;
  const avatar = AVATAR_PALETTE[Math.max(memberIndex, 0) % AVATAR_PALETTE.length]!;

  const describedBy = useId();

  // Concluir/desfazer: o status muda na tela ANTES da resposta do servidor (no onSubmit do
  // formulário, fora da transição da action — setState dentro de uma action assíncrona só
  // aparece quando ela termina) e a action roda com `no_refresh` (sem reler a página inteira).
  // Erro ou queda de rede reverte e avisa.
  const [, completeDispatch, completePending] = useActionState(
    async (prev: Awaited<ReturnType<typeof completeOccurrence>>, fd: FormData) => {
      fd.set("no_refresh", "1");
      try {
        const res = await completeOccurrence(prev, fd);
        if (res.status === "error") {
          onStatusChange?.(occurrence.id, null);
          toast.error(res.message ?? "Não foi possível concluir. Tente novamente.");
        } else {
          onCompleted?.(occurrence);
        }
        return res;
      } catch {
        // Não relança: erro em action vai para o error boundary e derrubaria a página.
        onStatusChange?.(occurrence.id, null);
        toast.error("Não foi possível concluir. Verifique a conexão e tente novamente.");
        return { status: "error" as const, message: "Falha de conexão." };
      }
    },
    initialFormState,
  );
  const [undoState, undoDispatch, undoPending] = useActionState(
    async (prev: Awaited<ReturnType<typeof undoComplete>>, fd: FormData) => {
      fd.set("no_refresh", "1");
      try {
        const res = await undoComplete(prev, fd);
        if (res.status === "error") {
          onStatusChange?.(occurrence.id, null);
          toast.error(res.message ?? "Não foi possível desfazer. Tente novamente.");
        }
        return res;
      } catch {
        onStatusChange?.(occurrence.id, null);
        toast.error("Não foi possível desfazer. Verifique a conexão e tente novamente.");
        return { status: "error" as const, message: "Falha de conexão." };
      }
    },
    initialFormState,
  );
  const isCompleted = occurrence.status === "completed";
  const isOverdue = !isCompleted && occurrence.scheduled_for < today;
  const isMine = !!userId && occurrence.assigned_to === userId;
  const time = formatTime(occurrence.task.due_time);
  const freq = occurrence.task.routine?.frequency_type;
  const isHigh = occurrence.task.priority === "alta";

  // Quem: responsável, ou "Compartilhada" quando ninguém pegou (qualquer morador pode fazer).
  const who = isMine
    ? "Você"
    : assignedMember
      ? firstName(assignedMember.name)
      : rotationInfo?.currentMemberName
        ? firstName(rotationInfo.currentMemberName)
        : "Compartilhada";

  const metaParts: string[] = [who];
  if (isOverdue) metaParts.push(`desde ${formatShortDate(occurrence.scheduled_for)}`);
  if (time) metaParts.push(time);
  if (roomName) metaParts.push(roomName);

  const checklist = occurrence.task.checklist ?? [];
  const cl = checklistProgress(checklist, occurrence.checklist_states);
  const title = occurrence.task.title;

  const checked = isCompleted || completePending;
  // Só pendentes entram na seleção — já concluídas não fazem sentido no "Concluir N".
  const selectable = selectionMode && !isCompleted;

  // Conteúdo do título: mesmo em modo de seleção ou gatilho da folha — só muda o botão em volta.
  const titleInner = (
    <>
      <span style={{ flex: 1, minWidth: 0 }}>
        <span style={{ display: "flex", alignItems: "center", gap: 6, minWidth: 0 }}>
          <span
            style={{
              fontSize: 14.5,
              fontWeight: 600,
              color: isCompleted ? "var(--muted-foreground)" : "var(--foreground)",
              textDecoration: isCompleted ? "line-through" : "none",
              textDecorationThickness: 1.5,
              // Até 2 linhas: em 320px um título comum ("Trocar a roupa de cama") não cabe em 1.
              display: "-webkit-box",
              WebkitBoxOrient: "vertical",
              WebkitLineClamp: 2,
              overflow: "hidden",
              overflowWrap: "anywhere",
              minWidth: 0,
            }}
          >
            {title}
          </span>
          {isHigh && !isCompleted ? (
            <span
              title="Prioridade alta"
              aria-hidden
              style={{ width: 6, height: 6, borderRadius: 3, background: "#C8643C", flexShrink: 0 }}
            />
          ) : null}
        </span>
        <span
          style={{
            fontSize: 12,
            marginTop: 2,
            color: isOverdue ? "var(--warn-ink)" : "var(--muted-foreground)",
            display: "flex",
            alignItems: "center",
            gap: 6,
            minWidth: 0,
          }}
        >
          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
            {metaParts.join(" · ")}
          </span>
          {freq && freq !== "once" ? (
            <span
              title={rotationInfo ? `${FREQUENCY_SHORT[freq]} · rodízio ${rotationInfo.name}` : FREQUENCY_SHORT[freq]}
              style={{ display: "inline-flex", alignItems: "center", gap: 3, flexShrink: 0 }}
            >
              <svg width={11} height={11} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                <path d="M17 2l3 3-3 3" />
                <path d="M4 11v-1a5 5 0 0 1 5-5h11" />
                <path d="M7 22l-3-3 3-3" />
                <path d="M20 13v1a5 5 0 0 1-5 5H4" />
              </svg>
              {FREQUENCY_SHORT[freq]}
            </span>
          ) : null}
        </span>
      </span>
      {assignedMember ? (
        <span
          aria-hidden="true"
          className="flex shrink-0 items-center justify-center rounded-full"
          style={{ width: 28, height: 28, fontSize: 11, fontWeight: 700, background: avatar.bg, color: avatar.color }}
        >
          {getInitial(assignedMember.name)}
        </span>
      ) : null}
      {/* Progresso das subtarefas (abre a folha, onde se marcam os itens) */}
      {checklist.length > 0 ? (
        <span
          aria-hidden
          className="flex shrink-0 items-center rounded-lg px-2"
          style={{ height: 28, fontSize: 12, fontWeight: 500, color: "var(--muted-foreground)", background: "var(--secondary)" }}
        >
          {cl.done}/{cl.total}
        </span>
      ) : null}
      {/* Descrição acessível: o aria-label do gatilho cobre só o título (contrato dos e2e). */}
      <span id={describedBy} className="sr-only">
        {[isHigh && !isCompleted ? "Prioridade alta" : null, metaParts.join(", "), checklist.length > 0 ? `Checklist: ${cl.done} de ${cl.total} feitos` : null]
          .filter(Boolean)
          .join(". ")}
      </span>
    </>
  );

  return (
    <div className="prow" data-done={isCompleted ? "1" : "0"} data-selected={selected ? "1" : "0"}>
      <div style={{ minHeight: 58, display: "flex", alignItems: "center", gap: 4, padding: "0 4px 0 2px" }}>
        {/* Concluir / desfazer — área de toque 44, bolinha visual 24. Em modo de seleção vira caixa
            de seleção (não conclui): o toque único (sem seleção) continua concluindo como antes. */}
        {selectable ? (
          <button
            type="button"
            aria-label={selected ? `Remover da seleção: ${occurrence.task.title}` : `Selecionar: ${occurrence.task.title}`}
            aria-pressed={selected}
            onClick={() => onToggleSelect?.(occurrence.id)}
            className="focus-visible:outline-2 focus-visible:outline-offset-[-4px] rounded-full"
            style={{
              width: 44,
              height: 44,
              flexShrink: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              background: "transparent",
              border: "none",
              cursor: "pointer",
            }}
          >
            <span
              style={{
                width: 24,
                height: 24,
                borderRadius: 7,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                background: selected ? "var(--nav-active)" : "transparent",
                color: "var(--nav-active-ink)",
                border: selected ? "none" : "1.5px solid var(--muted-foreground)",
                transition: "background 140ms ease",
              }}
            >
              {selected ? (
                <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                  <path d="M5 12.5l4.5 4.5L19 7.5" />
                </svg>
              ) : null}
            </span>
          </button>
        ) : (
          <form
            action={isCompleted ? undoDispatch : completeDispatch}
            onSubmit={() => onStatusChange?.(occurrence.id, isCompleted ? "pending" : "completed")}
            style={{ flexShrink: 0 }}
          >
            <input type="hidden" name="occurrence_id" value={occurrence.id} />
            <button
              type="submit"
              disabled={completePending || undoPending}
              aria-label={isCompleted ? `Desfazer conclusão: ${occurrence.task.title}` : `Concluir: ${occurrence.task.title}`}
              aria-pressed={isCompleted}
              className="group focus-visible:outline-2 focus-visible:outline-offset-[-4px] rounded-full"
              style={{
                width: 44,
                height: 44,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                background: "transparent",
                border: "none",
                cursor: completePending || undoPending ? "default" : "pointer",
              }}
            >
              <span
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: 12,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  background: checked ? "var(--done-bg)" : "transparent",
                  color: "var(--done-ink)",
                  boxShadow: checked ? "inset 0 0 0 1.5px var(--done-ring)" : "none",
                  border: checked ? "none" : "1.5px solid var(--muted-foreground)",
                  opacity: undoPending ? 0.5 : 1,
                  transition: "background 140ms ease, transform 140ms ease",
                  transform: completePending ? "scale(0.92)" : "none",
                }}
              >
                {checked ? (
                  <svg width={12} height={12} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                    <path d="M5 12.5l4.5 4.5L19 7.5" />
                  </svg>
                ) : null}
              </span>
            </button>
          </form>
        )}

        {/* Título + meta + checklist: fora da seleção é o gatilho da folha; em seleção, (de)seleciona */}
        {selectable ? (
          <button
            type="button"
            aria-label={selected ? `Remover da seleção: ${title}` : `Selecionar: ${title}`}
            aria-pressed={selected}
            aria-describedby={describedBy}
            onClick={() => onToggleSelect?.(occurrence.id)}
            className="rounded-xl text-left focus-visible:outline-2 focus-visible:outline-offset-[-2px]"
            style={{
              flex: 1,
              minWidth: 0,
              minHeight: 58,
              display: "flex",
              alignItems: "center",
              gap: 8,
              padding: "9px 10px 9px 6px",
              marginLeft: -6,
              background: "transparent",
              border: "none",
              cursor: "pointer",
              color: "inherit",
            }}
          >
            {titleInner}
          </button>
        ) : (
          <TaskSheet
            occurrence={occurrence}
            today={today}
            userId={userId}
            canManage={canManage}
            homeMembers={homeMembers}
            rooms={rooms}
            rotationInfo={rotationInfo}
            onStatusChange={onStatusChange}
            trigger={
              <button
                type="button"
                aria-label={`Abrir tarefa: ${title}`}
                aria-describedby={describedBy}
                className="rounded-xl text-left focus-visible:outline-2 focus-visible:outline-offset-[-2px]"
                style={{
                flex: 1,
                minWidth: 0,
                minHeight: 58,
                display: "flex",
                alignItems: "center",
                gap: 8,
                // 6px à esquerda (compensado na margem) para o anel de foco não cortar a 1ª letra.
                padding: "9px 10px 9px 6px",
                marginLeft: -6,
                background: "transparent",
                border: "none",
                cursor: "pointer",
                color: "inherit",
              }}
            >
              {titleInner}
            </button>
          }
          />
        )}
      </div>

      {/* Nota da ocorrência (alinhada ao título: 2 + 44 + 4 = 50px) e erro do desfazer */}
      {occurrence.notes || (undoState.status === "error" && undoState.message) ? (
        <div style={{ padding: "0 14px 12px 50px", display: "flex", flexDirection: "column", gap: 8 }}>
          {occurrence.notes ? (
            <p style={{ fontSize: 12, color: "var(--muted-foreground)", fontStyle: "italic" }}>
              &ldquo;{occurrence.notes}&rdquo;
            </p>
          ) : null}
          {undoState.status === "error" && undoState.message ? (
            <p style={{ fontSize: 12, color: "var(--destructive)" }}>{undoState.message}</p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
