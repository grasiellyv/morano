"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { exportAccountData } from "@/features/auth/actions";
import { Button } from "@/components/ui/button";

/**
 * Baixa um JSON com os dados que o próprio usuário pode ver (perfil + dados
 * da casa atual). `exportAccountData` não é uma action de FormState — só
 * lê dados e devolve a string pronta para virar arquivo.
 */
export function ExportDataButton() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState(false);

  async function handleClick() {
    setPending(true);
    setError(false);
    try {
      const json = await exportAccountData();
      const blob = new Blob([json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `meus-dados-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch {
      setError(true);
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="space-y-2">
      <Button type="button" variant="outline" size="sm" onClick={handleClick} disabled={pending}>
        <Download aria-hidden />
        {pending ? "Preparando…" : "Exportar meus dados"}
      </Button>
      {error ? (
        <p className="text-sm text-destructive">Não foi possível preparar o arquivo. Tente novamente.</p>
      ) : null}
    </div>
  );
}
