"use client";

import { useActionState, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { initialFormState } from "@/features/auth/form-state";
import { deleteAccount } from "@/features/auth/account-actions";

export function DeleteAccountForm() {
  const [state, dispatch, pending] = useActionState(deleteAccount, initialFormState);
  const [value, setValue] = useState("");
  const ready = value.trim().toUpperCase() === "EXCLUIR";
  const error = state.status === "error" ? (state.fieldErrors?.confirm ?? state.message) : null;

  return (
    <form action={dispatch} className="space-y-3">
      <label className="block space-y-1.5">
        <span className="text-sm font-semibold">Para confirmar, digite EXCLUIR</span>
        <Input
          name="confirm"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          autoComplete="off"
          autoCapitalize="characters"
          disabled={pending}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "excluir-erro" : undefined}
        />
      </label>
      {error ? (
        <p id="excluir-erro" role="alert" className="text-destructive text-[13px]">
          {error}
        </p>
      ) : null}
      <Button type="submit" variant="destructive" className="w-full" disabled={!ready || pending}>
        {pending ? "Excluindo…" : "Excluir minha conta para sempre"}
      </Button>
    </form>
  );
}
