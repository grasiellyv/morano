import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { ph, providerRender } = vi.hoisted(() => ({
  providerRender: vi.fn(),
  ph: {
    init: vi.fn(),
    opt_in_capturing: vi.fn(),
    opt_out_capturing: vi.fn(),
    reset: vi.fn(),
  },
}));
vi.mock("posthog-js", () => ({ default: ph }));
vi.mock("posthog-js/react", () => ({
  PostHogProvider: ({ children }: { children: React.ReactNode }) => {
    providerRender();
    return children;
  },
}));

import { PostHogProvider } from "./posthog-provider";
import { CONSENT_KEY, setAnalyticsConsent } from "@/features/analytics/consent";
import { AnalyticsConsentSetting } from "@/features/analytics/consent-ui";

const app = () => render(<PostHogProvider userId="u1">conteúdo</PostHogProvider>);

describe("PostHog só com consentimento", () => {
  beforeEach(() => {
    localStorage.clear();
    Object.values(ph).forEach((f) => f.mockReset());
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", "phc_teste");
  });
  afterEach(() => {
    cleanup();
    vi.unstubAllEnvs();
  });

  it("sem PostHog configurado: não pergunta, não mostra o controle e não inicia", () => {
    vi.stubEnv("NEXT_PUBLIC_POSTHOG_KEY", "");
    app();
    expect(screen.queryByRole("button", { name: "Aceitar" })).toBeNull();
    render(<AnalyticsConsentSetting />);
    expect(screen.queryByRole("switch")).toBeNull();
    act(() => setAnalyticsConsent("granted"));
    expect(ph.init).not.toHaveBeenCalled();
  });

  it("sem resposta: não inicia e pergunta", () => {
    app();
    expect(ph.init).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Aceitar" })).toBeTruthy();
    expect(screen.getByRole("button", { name: "Recusar" })).toBeTruthy();
  });

  it("recusou: não inicia e não pergunta de novo", () => {
    app();
    fireEvent.click(screen.getByRole("button", { name: "Recusar" }));
    expect(ph.init).not.toHaveBeenCalled();
    expect(localStorage.getItem(CONSENT_KEY)).toBe("denied");
    expect(screen.queryByRole("button", { name: "Aceitar" })).toBeNull();
  });

  it("aceitou: inicia", () => {
    app();
    fireEvent.click(screen.getByRole("button", { name: "Aceitar" }));
    expect(ph.init).toHaveBeenCalledTimes(1);
  });

  it("revogou depois de aceitar: para de coletar", () => {
    localStorage.setItem(CONSENT_KEY, "granted");
    app();
    expect(ph.init).toHaveBeenCalledTimes(1);
    act(() => setAnalyticsConsent("denied"));
    expect(ph.opt_out_capturing).toHaveBeenCalled();
    expect(ph.reset).toHaveBeenCalled();
  });

  it("mudar o consentimento não re-renderiza o provider que envolve a página", () => {
    app();
    providerRender.mockClear();
    act(() => setAnalyticsConsent("granted"));
    expect(ph.init).toHaveBeenCalledTimes(1);
    expect(providerRender).not.toHaveBeenCalled();
  });

  it("o perfil permite mudar a escolha", () => {
    localStorage.setItem(CONSENT_KEY, "granted");
    render(<AnalyticsConsentSetting />);
    fireEvent.click(screen.getByRole("switch"));
    expect(localStorage.getItem(CONSENT_KEY)).toBe("denied");
  });
});
