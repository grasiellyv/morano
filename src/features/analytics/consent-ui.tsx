"use client";

import Link from "next/link";
import { analyticsConfigured, setAnalyticsConsent, useAnalyticsConsent } from "./consent";

export function AnalyticsConsentBanner() {
  const consent = useAnalyticsConsent();
  if (!analyticsConfigured() || consent !== null) return null;

  return (
    <section
      aria-label="Medição de uso"
      className="fixed inset-x-3 bottom-24 z-50 mx-auto max-w-md rounded-2xl border p-4"
      style={{ background: "var(--card)", borderColor: "var(--border)", boxShadow: "var(--shadow)" }}
    >
      <p className="text-[13px] leading-snug">
        Podemos medir como você usa o Morano para melhorar o app? Usamos o PostHog, que guarda
        dados no seu navegador. O app funciona igual se você recusar.{" "}
        <Link href="/privacidade" className="underline underline-offset-4">
          Saiba mais
        </Link>
      </p>
      <div className="mt-3 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => setAnalyticsConsent("denied")}
          className="min-h-11 rounded-xl border text-[14px] font-medium"
          style={{ borderColor: "var(--border)" }}
        >
          Recusar
        </button>
        <button
          type="button"
          onClick={() => setAnalyticsConsent("granted")}
          className="min-h-11 rounded-xl border text-[14px] font-medium"
          style={{ borderColor: "var(--border)" }}
        >
          Aceitar
        </button>
      </div>
    </section>
  );
}

export function AnalyticsConsentSetting() {
  const on = useAnalyticsConsent() === "granted";
  if (!analyticsConfigured()) return null;

  return (
    <label className="flex min-h-11 items-center justify-between gap-3 text-[14px]">
      <span>
        Medição de uso
        <span className="block text-[12px]" style={{ color: "var(--muted-foreground)" }}>
          Permite que o PostHog registre telas e interações. Vale para este aparelho.
        </span>
      </span>
      <input
        type="checkbox"
        role="switch"
        className="size-5 accent-[var(--primary)]"
        checked={on}
        onChange={() => setAnalyticsConsent(on ? "denied" : "granted")}
      />
    </label>
  );
}
