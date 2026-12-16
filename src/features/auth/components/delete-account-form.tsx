"use client";

import { useActionState, useState } from "react";
import { Trash2 } from "lucide-react";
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
        <span className="block text-sm font-semibold text-[#912018]">Para confirmar, digite EXCLUIR</span>
        <Input
          name="confirm"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          autoComplete="off"
          autoCapitalize="characters"
          disabled={pending}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? "excluir-erro" : undefined}
          className="rounded-[12px] border-[#B42318]/40 bg-white focus-visible:border-[#B42318]"
        />
      </label>
      {error ? (
        <p id="excluir-erro" role="alert" className="text-[13px] text-[#912018]">
          {error}
        </p>
      ) : null}
      {/* Cores próprias nos dois estados: o desabilitado padrão (opacidade) derruba o contraste do texto. */}
      <button
        type="submit"
        disabled={!ready || pending}
        className="flex min-h-12 w-full items-center justify-center gap-2 rounded-[12px] bg-[#B42318] px-4 text-[15px] font-semibold text-white outline-none transition-colors hover:bg-[#912018] focus-visible:ring-2 focus-visible:ring-[#B42318] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:bg-[#E9E5E3] disabled:text-[#4A4550]"
      >
        <Trash2 aria-hidden size={18} strokeWidth={1.75} />
        {pending ? "Excluindo…" : "Excluir minha conta para sempre"}
      </button>
    </form>
  );
}
