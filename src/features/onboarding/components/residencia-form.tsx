"use client";

import { useActionState, type ReactNode } from "react";
import { useForm, type UseFormRegisterReturn } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { saveResidencia } from "@/features/onboarding/actions";
import { residenciaSchema } from "@/features/onboarding/schemas";
import { initialFormState } from "@/features/auth/form-state";
import { useValidatedSubmit } from "@/features/auth/components/use-validated-submit";
import { Field, FormFeedback, SubmitButton } from "@/features/auth/components/form-parts";
import { TimezoneDetector } from "@/components/onboarding/timezone-detector";
import { OnboardingStepper } from "@/features/onboarding/components/onboarding-stepper";
import { Label } from "@/components/ui/label";

// Fuso horário é detectado client-side; não é validado no cliente.
// resident_count usa z.number() (sem coerce) porque RHF vai ler valueAsNumber
// diretamente do input[type=number]. O servidor continua usando z.coerce.
const clientSchema = residenciaSchema.omit({ timezone: true }).extend({
  resident_count: z
    .number({ error: "Informe o número de moradores" })
    .int("Deve ser um número inteiro")
    .min(1, "Mínimo 1 morador")
    .max(20, "Máximo 20 moradores"),
});
type ClientFormValues = z.infer<typeof clientSchema>;

function SelectField({
  id,
  label,
  error,
  registration,
  children,
}: {
  id: string;
  label: string;
  error: string | undefined;
  registration: UseFormRegisterReturn;
  children: ReactNode;
}) {
  const errorId = `${id}-erro`;
  return (
    <div className="field">
      <Label htmlFor={id} className="field-label text-[11.5px] leading-[1.2] font-semibold">
        {label}
      </Label>
      <select
        id={id}
        className="field-input"
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? errorId : undefined}
        {...registration}
      >
        {children}
      </select>
      {error ? (
        <p id={errorId} className="field-error">
          {error}
        </p>
      ) : null}
    </div>
  );
}

export function ResidenciaForm() {
  const [state, formAction, pending] = useActionState(saveResidencia, initialFormState);

  const form = useForm<ClientFormValues>({
    resolver: zodResolver(clientSchema),
    defaultValues: {
      name: "Minha casa",
      property_type: "apartamento",
      ownership_type: "proprio",
      household_type: "sozinho",
      resident_count: 1,
    },
  });

  const { formRef, onSubmit } = useValidatedSubmit(form, formAction);
  const errors = form.formState.errors;
  const serverErrors = state.fieldErrors;

  return (
    <form
      ref={formRef}
      action={formAction}
      onSubmit={onSubmit}
      noValidate
      className="ob-form"
    >
      <div className="ob-body">
        <div>
          <OnboardingStepper step={1} />
          <div className="ob-head">
            <h1 className="h1">Sua residência</h1>
            <p className="small">Conte-nos sobre o seu lar para personalizarmos sua rotina.</p>
          </div>
        </div>

        <FormFeedback state={state} />

        <Field
          id="name"
          label="Nome da residência"
          type="text"
          autoComplete="off"
          registration={form.register("name")}
          error={errors.name?.message ?? serverErrors?.name}
        />

        <SelectField
          id="property_type"
          label="Tipo de imóvel"
          registration={form.register("property_type")}
          error={errors.property_type?.message ?? serverErrors?.property_type}
        >
          <option value="apartamento">Apartamento</option>
          <option value="casa">Casa</option>
          <option value="sobrado">Sobrado</option>
          <option value="studio_kitnet">Studio / Kitnet</option>
          <option value="outro">Outro</option>
        </SelectField>

        <SelectField
          id="ownership_type"
          label="Situação do imóvel"
          registration={form.register("ownership_type")}
          error={errors.ownership_type?.message ?? serverErrors?.ownership_type}
        >
          <option value="proprio">Próprio</option>
          <option value="alugado">Alugado</option>
          <option value="outro">Outro</option>
        </SelectField>

        <SelectField
          id="household_type"
          label="Composição do lar"
          registration={form.register("household_type")}
          error={errors.household_type?.message ?? serverErrors?.household_type}
        >
          <option value="sozinho">Sozinho(a)</option>
          <option value="casal">Casal</option>
          <option value="familia">Família</option>
          <option value="compartilhada">Compartilhada</option>
          <option value="outro">Outro</option>
        </SelectField>

        <Field
          id="resident_count"
          label="Número de moradores"
          type="number"
          min={1}
          max={20}
          registration={form.register("resident_count", { valueAsNumber: true })}
          error={errors.resident_count?.message ?? serverErrors?.resident_count}
        />

        {/* Fuso horário detectado client-side */}
        <TimezoneDetector />
      </div>

      <div className="ob-foot">
        <SubmitButton pending={pending} pendingLabel="Salvando…">
          Continuar
        </SubmitButton>
      </div>
    </form>
  );
}
