"use client";

import posthog from "posthog-js";
import { PostHogProvider as PHProvider } from "posthog-js/react";
import { useEffect, useRef } from "react";
import { analyticsConfigured, useAnalyticsConsent } from "@/features/analytics/consent";
import { AnalyticsConsentBanner } from "@/features/analytics/consent-ui";

export function PostHogProvider({
  userId,
  children,
}: {
  userId: string;
  children: React.ReactNode;
}) {
  return (
    <>
      <PHProvider client={posthog}>{children}</PHProvider>
      <AnalyticsGate userId={userId} />
    </>
  );
}

/**
 * Irmão do provider, nunca pai da página: ler o consentimento re-renderiza logo depois da
 * hidratação, e o PHProvider cria um contexto novo a cada render — acima da página, isso
 * derruba os Suspense que ainda estão chegando por streaming e duplica o conteúdo.
 */
function AnalyticsGate({ userId }: { userId: string }) {
  const consent = useAnalyticsConsent();
  const started = useRef(false);

  // LGP-05: nada do PostHog roda (nem requisição, nem cookie) antes do "Aceitar".
  useEffect(() => {
    if (!analyticsConfigured()) return;
    if (consent === "granted") {
      if (started.current) {
        posthog.opt_in_capturing();
        return;
      }
      started.current = true;
      posthog.init(process.env.NEXT_PUBLIC_POSTHOG_KEY!, {
        api_host: process.env.NEXT_PUBLIC_POSTHOG_HOST,
        person_profiles: "identified_only",
        ip: false,
        capture_pageview: true,
        session_recording: { maskAllInputs: true },
        loaded(ph) {
          ph.opt_in_capturing();
          ph.identify(userId);
        },
      });
    } else if (consent === "denied" && started.current) {
      posthog.opt_out_capturing();
      posthog.reset();
    }
  }, [consent, userId]);

  return <AnalyticsConsentBanner />;
}
