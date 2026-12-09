"use client";

import { useEffect, useRef, type ElementType } from "react";
import { AlertTriangle, Check, Pause, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Tile } from "@/components/ui/tile";

type Props = {
  kind: "discontinue" | "delete";
  title: string;
  subtaskCount: number;
  pending: boolean;
  onBack: () => void;
  onConfirm: () => void;
  /** Elemento da pergunta; na folha vira o SheetTitle, para ser o nome acessível do diálogo. */
  headingAs?: ElementType;
};

/**
 * Confirmação dentro da folha da tarefa (ConfirmSheet do mockup `task-sheet.jsx`).
 * Descontinuar = tile lilás, botão escuro (tem desfazer no aviso).
 * Excluir = tile pêssego, botão laranja (sem desfazer).
 */
export function TaskSheetConfirm({ kind, title, subtaskCount: n, pending, onBack, onConfirm, headingAs: Heading = "p" }: Props) {
  const dis = kind === "discontinue";
  const bullets = dis
    ? ["sai da rotina de todos os moradores", "o que já foi feito continua no histórico", "dá para reativar quando quiser"]
    : [
        ...(n > 1 ? [`as ${n} subtarefas vão junto`] : n === 1 ? ["a subtarefa vai junto"] : []),
        "o histórico dessa tarefa é apagado",
        "se era recorrente, para de repetir",
      ];
  const name = `“${title}”`;
  const goesWith = n > 1 ? `e suas ${n} subtarefas saem da casa` : n === 1 ? "e sua subtarefa sai da casa" : "sai da casa";
  // Ao abrir a confirmação, o foco vai para a opção segura ("voltar").
  const backRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    backRef.current?.focus();
  }, []);

  return (
    <div>
      <div className="row g12" style={{ marginBottom: 12 }}>
        <Tile tone={dis ? "lilac" : "peach"} size="lg" aria-hidden>
          {dis ? <Pause size={20} strokeWidth={2} /> : <AlertTriangle size={20} strokeWidth={2} />}
        </Tile>
        <div style={{ flex: 1, minWidth: 0 }}>
          <p className="eyebrow" style={{ marginBottom: 4 }}>{dis ? "tirar do plano" : "apagar de vez"}</p>
          <Heading className="h2" style={{ fontSize: 21 }}>{dis ? "Descontinuar esta tarefa?" : "Excluir esta tarefa?"}</Heading>
        </div>
      </div>
      <p className="small" style={{ marginBottom: 12, overflowWrap: "anywhere" }}>
        {dis
          ? `${name} sai do plano de hoje em diante. Nada vira atraso — ela simplesmente deixa de aparecer.`
          : `${name} ${goesWith}. Depois de confirmar, não dá para desfazer.`}
      </p>
      <ul className="flat" style={{ padding: "12px 14px", marginBottom: 16 }}>
        {bullets.map((b) => (
          <li key={b} className="row g8" style={{ padding: "4px 0", alignItems: "flex-start" }}>
            {dis ? (
              <Check size={12} strokeWidth={2.5} aria-hidden style={{ color: "var(--mint)", marginTop: 2, flexShrink: 0 }} />
            ) : (
              <X size={12} strokeWidth={2.5} aria-hidden style={{ color: "var(--orange)", marginTop: 2, flexShrink: 0 }} />
            )}
            <span className="small" style={{ fontSize: 11.5 }}>{b}</span>
          </li>
        ))}
      </ul>
      <div className="row g8">
        <Button ref={backRef} type="button" variant="outline" className="grow" aria-disabled={pending || undefined} onClick={() => !pending && onBack()}>
          voltar
        </Button>
        <Button
          type="button"
          className="grow"
          aria-disabled={pending || undefined}
          onClick={() => !pending && onConfirm()}
          style={dis ? undefined : { background: "var(--orange)", color: "#fff" }}
        >
          {dis ? "Descontinuar" : "Excluir"}
        </Button>
      </div>
    </div>
  );
}
