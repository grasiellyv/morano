"use client";

import { useEffect, useRef, useState } from "react";
import { publicEnv } from "@/lib/env";
import { CAPTCHA_FIELD } from "../captcha";

type TurnstileApi = {
  render: (el: HTMLElement, options: Record<string, unknown>) => string;
  reset: (id?: string) => void;
  remove: (id?: string) => void;
};

declare global {
  interface Window {
    turnstile?: TurnstileApi;
  }
}

const SCRIPT_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
let scriptPromise: Promise<TurnstileApi> | null = null;

function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile);
  scriptPromise ??= new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement("script");
    script.src = SCRIPT_SRC;
    script.async = true;
    script.onload = () => (window.turnstile ? resolve(window.turnstile) : reject(new Error("turnstile")));
    script.onerror = () => {
      scriptPromise = null;
      reject(new Error("turnstile"));
    };
    document.head.appendChild(script);
  });
  return scriptPromise;
}

/**
 * Captcha do Cloudflare Turnstile. Sem `NEXT_PUBLIC_TURNSTILE_SITE_KEY` não desenha nada e
 * avisa `onReady(true)`, então os formulários funcionam como antes. Com a chave, só avisa
 * `onReady(true)` depois que o Cloudflare entrega um token. O token vale para um envio:
 * `resetKey` deve mudar a cada resposta do servidor para pedir um novo.
 */
export function TurnstileField({
  resetKey,
  onReady,
}: {
  resetKey: unknown;
  onReady: (ready: boolean) => void;
}) {
  const siteKey = publicEnv.turnstileSiteKey;
  const box = useRef<HTMLDivElement>(null);
  const widgetId = useRef<string | undefined>(undefined);
  const [token, setToken] = useState("");
  const [failed, setFailed] = useState(false);
  const readyRef = useRef(onReady);
  useEffect(() => {
    readyRef.current = onReady;
  });

  useEffect(() => {
    if (!siteKey) {
      readyRef.current(true);
      return;
    }
    readyRef.current(false);
    let cancelled = false;
    loadTurnstile()
      .then((api) => {
        if (cancelled || !box.current) return;
        widgetId.current = api.render(box.current, {
          sitekey: siteKey,
          language: "pt-br",
          appearance: "interaction-only",
          "response-field": false,
          callback: (value: string) => {
            setToken(value);
            readyRef.current(true);
          },
          "expired-callback": () => {
            setToken("");
            readyRef.current(false);
          },
          "error-callback": () => {
            setToken("");
            setFailed(true);
            readyRef.current(false);
          },
        });
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
      if (widgetId.current) window.turnstile?.remove(widgetId.current);
      widgetId.current = undefined;
    };
  }, [siteKey]);

  // Cada resposta do servidor consumiu o token: pede outro.
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    if (!siteKey || !widgetId.current) return;
    setToken("");
    readyRef.current(false);
    window.turnstile?.reset(widgetId.current);
  }, [resetKey, siteKey]);

  if (!siteKey) return null;
  return (
    <>
      <div ref={box} />
      <input type="hidden" name={CAPTCHA_FIELD} value={token} />
      {failed ? (
        <p role="alert" className="text-sm text-destructive">
          Não conseguimos carregar a verificação de segurança. Recarregue a página e tente de novo.
        </p>
      ) : null}
    </>
  );
}
