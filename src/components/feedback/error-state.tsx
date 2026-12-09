"use client";

import { AlertTriangle } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "@/components/ui/button";
import { Tile } from "@/components/ui/tile";

import { StateArt } from "./state-art";

type ErrorStateProps = {
  title?: string;
  description?: string;
  /** Identificador do erro (error.digest) para casar com os logs do servidor. */
  digest?: string;
  onRetry: () => void;
  /** Ação secundária (ex.: link "Ir para início"). */
  secondary?: ReactNode;
};

export function ErrorState({
  title = "Não conseguimos atualizar",
  description = "Algo deu errado do nosso lado. Tente de novo em instantes ou volte para o início.",
  digest,
  onRetry,
  secondary,
}: ErrorStateProps) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
      <StateArt name="erro" size={120} />
      <Tile tone="peach" size="lg">
        <AlertTriangle aria-hidden className="size-5" />
      </Tile>
      <h2 className="h2">{title}</h2>
      <p className="small max-w-sm">{description}</p>
      <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
        <Button onClick={onRetry}>Tentar novamente</Button>
        {secondary}
      </div>
      {digest ? <p className="mono small">ID: {digest}</p> : null}
    </div>
  );
}
