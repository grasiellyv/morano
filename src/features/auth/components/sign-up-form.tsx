"use client";

import Link from "next/link";
import { useActionState, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { signUp } from "@/features/auth/actions";
import { publicEnv } from "@/lib/env";
import { initialFormState } from "@/features/auth/form-state";
import { signUpSchema } from "@/features/auth/schemas";
import { Field, FormFeedback, SubmitButton } from "./form-parts";
import { TurnstileField } from "./turnstile-field";
import { useValidatedSubmit } from "./use-validated-submit";

const linkClass = "auth-link-inline";

export function SignUpForm() {
  const [state, formAction, pending] = useActionState(signUp, initialFormState);
  const [captchaReady, setCaptchaReady] = useState(!publicEnv.turnstileSiteKey);
  const form = useForm({
    resolver: zodResolver(signUpSchema),
    defaultValues: { fullName: "", email: "", password: "" },
  });
  const { formRef, onSubmit } = useValidatedSubmit(form, formAction);
  const errors = form.formState.errors;
  const termsError = errors.termsAccepted?.message ?? state.fieldErrors?.termsAccepted;

  return (
    <form ref={formRef} action={formAction} onSubmit={onSubmit} noValidate className="space-y-5">
      <FormFeedback state={state} />
      <Field
        label="Nome"
        autoComplete="name"
        registration={form.register("fullName")}
        error={errors.fullName?.message ?? state.fieldErrors?.fullName}
      />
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
      <Field
        label="Senha"
        type="password"
        autoComplete="new-password"
        hint="Pelo menos 8 caracteres, com letras e números."
        registration={form.register("password")}
        error={errors.password?.message ?? state.fieldErrors?.password}
      />
      <div className="space-y-2">
        <div className="flex items-start gap-3">
          <span className="-my-2.5 -ml-2.5 flex size-11 shrink-0 items-center justify-center">
            <input
              id="termsAccepted"
              type="checkbox"
              className="accent-graphite focus-visible:ring-ring size-5 rounded outline-none focus-visible:ring-2"
              aria-invalid={termsError ? true : undefined}
              aria-describedby={termsError ? "termsAccepted-erro" : undefined}
              {...form.register("termsAccepted")}
            />
          </span>
          <label htmlFor="termsAccepted" className="small leading-6">
            Li e aceito os{" "}
            <Link href="/termos" target="_blank" className={linkClass}>
              Termos de Uso
              <span className="sr-only"> (abre em nova aba)</span>
            </Link>{" "}
            e a{" "}
            <Link href="/privacidade" target="_blank" className={linkClass}>
              Política de Privacidade
              <span className="sr-only"> (abre em nova aba)</span>
            </Link>
            .
          </label>
        </div>
        {termsError ? (
          <p id="termsAccepted-erro" className="field-error">
            {termsError}
          </p>
        ) : null}
      </div>
      <TurnstileField resetKey={state} onReady={setCaptchaReady} />
      <SubmitButton disabled={!captchaReady} pending={pending} pendingLabel="Criando conta…">
        Criar conta
      </SubmitButton>
    </form>
  );
}
