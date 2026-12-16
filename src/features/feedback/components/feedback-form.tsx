"use client";

import { useActionState, useState } from "react";
import { submitFeedback } from "@/features/feedback/actions";
import { initialFormState, type FormState } from "@/features/auth/form-state";
import { Button } from "@/components/ui/button";

export function FeedbackForm() {
  const [message, setMessage] = useState("");
  const [state, dispatch, pending] = useActionState(async (prev: FormState, fd: FormData) => {
    const result = await submitFeedback(prev, fd);
    if (result.status === "success") setMessage("");
    return result;
  }, initialFormState);

  return (
    <form action={dispatch} className="space-y-3">
      <label className="block">
        <span className="mb-2 block text-[12.5px] font-semibold">Sua mensagem</span>
        {/* Controlado: o React 19 limpa campos não controlados ao fim da action, inclusive em erro. */}
        <textarea
          name="message"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          rows={4}
          maxLength={2000}
          required
          disabled={pending}
          placeholder="Uma ideia, um problema, algo que faltou…"
          className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
        />
      </label>
      {state.status === "error" && state.message ? (
        <p role="alert" className="text-xs text-destructive">{state.message}</p>
      ) : null}
      {state.status === "success" && state.message ? (
        <p role="status" className="text-[13px]">{state.message}</p>
      ) : null}
      <Button type="submit" disabled={pending} className="w-full" style={{ height: 44 }}>
        {pending ? "Enviando…" : "Enviar"}
      </Button>
    </form>
  );
}
