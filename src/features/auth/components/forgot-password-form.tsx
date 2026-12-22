"use client";

import { useActionState, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { requestPasswordReset } from "@/features/auth/actions";
import { publicEnv } from "@/lib/env";
import { initialFormState } from "@/features/auth/form-state";
import { forgotPasswordSchema } from "@/features/auth/schemas";
import { Field, FormFeedback, SubmitButton } from "./form-parts";
import { TurnstileField } from "./turnstile-field";
import { useValidatedSubmit } from "./use-validated-submit";

export function ForgotPasswordForm() {
  const [state, formAction, pending] = useActionState(requestPasswordReset, initialFormState);
  const [captchaReady, setCaptchaReady] = useState(!publicEnv.turnstileSiteKey);
  const form = useForm({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: "" },
  });
  const { formRef, onSubmit } = useValidatedSubmit(form, formAction);
  const errors = form.formState.errors;

  return (
    <form ref={formRef} action={formAction} onSubmit={onSubmit} noValidate className="space-y-5">
      <FormFeedback state={state} />
      <Field
        label="E-mail"
        type="email"
        inputMode="email"
        autoComplete="email"
        autoCapitalize="none"
        spellCheck={false}
        registration={form.register("email")}
        error={errors.email?.message ?? state.fieldErrors?.email}
      />
      <TurnstileField resetKey={state} onReady={setCaptchaReady} />
      <SubmitButton disabled={!captchaReady} pending={pending} pendingLabel="Enviando…">
        Enviar link
      </SubmitButton>
    </form>
  );
}
