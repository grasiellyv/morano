"use client";

import { useSyncExternalStore } from "react";

export type AnalyticsConsent = "granted" | "denied";
export const CONSENT_KEY = "morano:analytics-consent";

/** Sem chave não há medição, então não há o que consentir. */
export const analyticsConfigured = () => Boolean(process.env.NEXT_PUBLIC_POSTHOG_KEY);

const listeners = new Set<() => void>();
// Vale quando o navegador bloqueia o localStorage: a escolha dura só até recarregar.
let memory: AnalyticsConsent | null = null;

function read(): AnalyticsConsent | null {
  try {
    const value = window.localStorage.getItem(CONSENT_KEY);
    return value === "granted" || value === "denied" ? value : null;
  } catch {
    return memory;
  }
}

export function setAnalyticsConsent(value: AnalyticsConsent) {
  memory = value;
  try {
    window.localStorage.setItem(CONSENT_KEY, value);
  } catch {
    // sem armazenamento: fica só em memória
  }
  listeners.forEach((notify) => notify());
}

function subscribe(notify: () => void) {
  listeners.add(notify);
  window.addEventListener("storage", notify);
  return () => {
    listeners.delete(notify);
    window.removeEventListener("storage", notify);
  };
}

/** `"unknown"` no servidor e na hidratação; `null` = a pessoa ainda não respondeu. */
export function useAnalyticsConsent(): AnalyticsConsent | null | "unknown" {
  return useSyncExternalStore(subscribe, read, () => "unknown" as const);
}
