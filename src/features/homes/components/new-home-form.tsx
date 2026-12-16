"use client";

import { useActionState, useEffect } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { initialFormState } from "@/features/auth/form-state";
import { createHome } from "@/features/homes/actions";

export function NewHomeForm() {
  const [state, dispatch, pending] = useActionState(createHome, initialFormState);

  // Recarrega o app inteiro, como na troca de casa: caches do cliente são da casa anterior.
  useEffect(() => {
    if (state.status === "success") window.location.assign("/inicio");
  }, [state]);

  const error = state.status === "error" ? (state.fieldErrors?.name ?? state.message) : null;
  return (
    <form action={dispatch} className="space-y-3">
      <label className="block space-y-1.5">
        <span className="text-sm font-semibold">Nome da casa</span>
        <Input
          name="name"
          required
          maxLength={80}
          placeholder="Ex.: Casa da praia"
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "nova-casa-erro" : undefined}
          disabled={pending}
        />
      </label>
      {error ? (
        <p id="nova-casa-erro" role="alert" className="text-destructive text-[13px]">
          {error}
        </p>
      ) : null}
      <Button type="submit" variant="add" className="w-full gap-2" disabled={pending || state.status === "success"}>
        <Plus aria-hidden size={18} strokeWidth={1.75} />
        {pending ? "Criando…" : "Criar casa"}
      </Button>
    </form>
  );
}
