"use client";

import { useState } from "react";
import { CommandCategories } from "./command-categories";
import { QuickCommand } from "./quick-command";
import { AssistantTour } from "./assistant-tour";

/**
 * Entrada do assistente no Início: exemplos por categoria (preenchem o campo, não enviam)
 * + o campo de comando rápido em si, com um tour guiado simples na primeira visita.
 * O texto é levantado para cá porque os exemplos escrevem no mesmo campo que o
 * `QuickCommand` usa para enviar.
 */
export function AssistantEntry() {
  const [text, setText] = useState("");

  return (
    <>
      <CommandCategories onPickExample={setText} />
      <QuickCommand value={text} onValueChange={setText} />
      <AssistantTour />
    </>
  );
}
