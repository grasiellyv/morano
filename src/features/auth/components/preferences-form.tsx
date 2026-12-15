"use client";

import { useActionState } from "react";
import { updatePreferences } from "@/features/auth/actions";
import { initialFormState } from "@/features/auth/form-state";

type Preferences = {
  theme: "claro" | "escuro";
  large_text: boolean;
  high_contrast: boolean;
};

/**
 * Os três campos são enviados juntos a cada submit (ver updatePreferences):
 * os dois checkboxes carregam hidden inputs com "false" para que o campo
 * sempre exista no FormData, mesmo desmarcado.
 */
export function PreferencesForm({ preferences }: { preferences: Preferences }) {
  const [state, formAction, pending] = useActionState(updatePreferences, initialFormState);

  return (
    <form action={formAction} className="space-y-4">
      <label className="flex cursor-pointer items-center justify-between gap-3">
        <span className="text-sm">Tema escuro</span>
        <input
          type="checkbox"
          name="theme"
          value="escuro"
          defaultChecked={preferences.theme === "escuro"}
          className="h-4 w-4 rounded border-input accent-primary"
        />
      </label>
      {/* Checkbox desmarcado não manda valor nenhum: este hidden é o fallback.
          Precisa vir DEPOIS do checkbox no DOM — com o mesmo name, o
          FormData usa o primeiro valor na ordem dos controles, e só o
          checkbox marcado aparece antes dele. */}
      <input type="hidden" name="theme" value="claro" />

      <label className="flex cursor-pointer items-center justify-between gap-3">
        <span className="text-sm">Texto ampliado</span>
        <input
          type="checkbox"
          name="large_text"
          value="true"
          defaultChecked={preferences.large_text}
          className="h-4 w-4 rounded border-input accent-primary"
        />
      </label>

      <label className="flex cursor-pointer items-center justify-between gap-3">
        <span className="text-sm">Alto contraste</span>
        <input
          type="checkbox"
          name="high_contrast"
          value="true"
          defaultChecked={preferences.high_contrast}
          className="h-4 w-4 rounded border-input accent-primary"
        />
      </label>

      <p className="text-xs text-muted-foreground">
        Essas preferências ainda não mudam a aparência do app — isso chega em uma atualização futura.
      </p>

      {state.status === "error" && state.message ? (
        <p className="text-sm text-destructive">{state.message}</p>
      ) : null}
      {state.status === "success" ? (
        <p className="text-sm text-green-600 dark:text-green-400">{state.message}</p>
      ) : null}

      <button
        type="submit"
        disabled={pending}
        className="rounded-md bg-primary px-6 py-2.5 text-sm font-medium text-primary-foreground hover:bg-primary/90 disabled:opacity-50"
      >
        {pending ? "Salvando..." : "Salvar"}
      </button>
    </form>
  );
}
