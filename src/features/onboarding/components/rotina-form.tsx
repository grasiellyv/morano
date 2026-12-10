"use client";

import { ArrowRight, Check } from "lucide-react";
import { useActionState, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { saveRotina } from "@/features/onboarding/actions";
import { ROUTINE_LEVELS, type RoutineLevel } from "@/features/onboarding/catalog";
import { initialFormState } from "@/features/auth/form-state";
import { useValidatedSubmit } from "@/features/auth/components/use-validated-submit";
import { FormFeedback, SubmitButton } from "@/features/auth/components/form-parts";
import { OnboardingStepper } from "@/features/onboarding/components/onboarding-stepper";

const clientSchema = z.object({
  routine_level: z.enum(ROUTINE_LEVELS),
});

type ClientFormValues = z.infer<typeof clientSchema>;

function FieldError({ id, msg }: { id: string; msg: string | undefined }) {
  if (!msg) return null;
  return (
    <p id={id} role="alert" className="field-error">
      {msg}
    </p>
  );
}

const LEVEL_CARDS: Array<{
  value: RoutineLevel;
  label: string;
  description: string;
}> = [
  {
    value: "leve",
    label: "Leve",
    description: "Tarefas essenciais, sem pressão",
  },
  {
    value: "equilibrada",
    label: "Equilibrada",
    description: "Cobertura completa no tempo que você tem",
  },
  {
    value: "detalhada",
    label: "Detalhada",
    description: "Máximo cuidado com cada ambiente",
  },
];

export function RotinaForm() {
  const [state, formAction, pending] = useActionState(saveRotina, initialFormState);

  const [selectedLevel, setSelectedLevel] = useState<RoutineLevel>("equilibrada");

  const form = useForm<ClientFormValues>({
    resolver: zodResolver(clientSchema),
    defaultValues: {
      routine_level: "equilibrada",
    },
  });

  const { formRef, onSubmit } = useValidatedSubmit(form, formAction);
  const errors = form.formState.errors;
  const serverErrors = state.fieldErrors;
  const levelError = errors.routine_level?.message ?? serverErrors?.routine_level;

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
          <OnboardingStepper step={3} />
          <div className="ob-head">
            <h1 className="h1">Sua rotina</h1>
            <p className="small">Escolha a intensidade da sua rotina de limpeza.</p>
          </div>
        </div>

        <FormFeedback state={state} />

        {/* Seletor de intensidade — hidden input sincronizado com RHF */}
        <div
          role="group"
          aria-labelledby="routine-level-label"
          aria-describedby={levelError ? "routine-level-erro" : undefined}
          className="field"
        >
          <p id="routine-level-label" className="field-label text-[11.5px] leading-[1.2] font-semibold">
            Intensidade da rotina
          </p>
          {/* Input oculto serializado no FormData */}
          <input type="hidden" name="routine_level" value={selectedLevel} readOnly />
          <div className="grid gap-[10px]">
            {LEVEL_CARDS.map((card) => {
              const selected = selectedLevel === card.value;
              return (
                <button
                  key={card.value}
                  type="button"
                  aria-pressed={selected}
                  onClick={() => {
                    setSelectedLevel(card.value);
                    void form.setValue("routine_level", card.value, {
                      shouldValidate: true,
                    });
                  }}
                  className="ob-choice"
                >
                  <span className="ob-choice-top">
                    <span className="h3">{card.label}</span>
                    <span className="ob-radio" aria-hidden>
                      <Check size={11} strokeWidth={3} />
                    </span>
                  </span>
                  <span className="small block">{card.description}</span>
                </button>
              );
            })}
          </div>
          <FieldError id="routine-level-erro" msg={levelError} />
        </div>
      </div>

      <div className="ob-foot">
        <SubmitButton pending={pending} pendingLabel="Calculando…">
          Ver sugestões
          <ArrowRight aria-hidden />
        </SubmitButton>
      </div>
    </form>
  );
}
