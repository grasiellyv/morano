"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { signIn } from "@/features/auth/actions";
import { publicEnv } from "@/lib/env";
import { initialFormState } from "@/features/auth/form-state";
import { signInSchema } from "@/features/auth/schemas";
import { Field, FormFeedback, SubmitButton } from "./form-parts";
import { TurnstileField } from "./turnstile-field";
import { useValidatedSubmit } from "./use-validated-submit";

export function SignInForm({ next }: { next?: string }) {
  const [state, formAction, pending] = useActionState(signIn, initialFormState);
  const [captchaReady, setCaptchaReady] = useState(!publicEnv.turnstileSiteKey);
  const form = useForm({
    resolver: zodResolver(signInSchema),
    defaultValues: { email: "", password: "" },
  });
  const { formRef, onSubmit } = useValidatedSubmit(form, formAction);
  const errors = form.formState.errors;

  return (
    <form ref={formRef} action={formAction} onSubmit={onSubmit} noValidate className="space-y-5">
      <FormFeedback state={state} />
      {next ? <input type="hidden" name="next" value={next} /> : null}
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
      <div className="space-y-2">
        <Field
          label="Senha"
          type="password"
          autoComplete="current-password"
          registration={form.register("password")}
          error={errors.password?.message ?? state.fieldErrors?.password}
        />
        <Link
          href="/recuperar-senha"
          className="auth-link"
        >
          Esqueci minha senha
        </Link>
      </div>
      <TurnstileField resetKey={state} onReady={setCaptchaReady} />
      <SubmitButton disabled={!captchaReady} pending={pending} pendingLabel="Entrando…">
        Entrar
      </SubmitButton>
    </form>
  );
}
