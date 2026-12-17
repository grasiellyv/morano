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

  return (
    <PHProvider client={posthog}>
      {children}
      <AnalyticsConsentBanner />
    </PHProvider>
  );
}
