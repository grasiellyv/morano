import { describe, expect, it } from "vitest";
import { scrubTokens } from "./sentry-scrub";

const T = "a".repeat(64);

describe("scrubTokens", () => {
  it.each([
    [`https://morano.app/lista/${T}`, "https://morano.app/lista/[token]"],
    [`https://morano.app/convite/${T}?error=x`, "https://morano.app/convite/[token]?error=x"],
    [`GET /convite/${T}`, "GET /convite/[token]"],
    [`/entrar?next=%2Fconvite%2F${T}`, "/entrar?next=%2Fconvite%2F[token]"],
    [`/rest/v1/home_invites?token=eq.${T}&select=id`, "/rest/v1/home_invites?token=eq.[token]&select=id"],
    ["https://morano.app/compras/modo", "https://morano.app/compras/modo"],
  ])("%s", (input, expected) => {
    expect(scrubTokens(input)).toBe(expected);
  });

  it("limpa URL, transação, breadcrumbs e spans de um evento, sem alterar o resto", () => {
    const event = {
      request: { url: `https://x/lista/${T}`, headers: { Referer: `https://x/convite/${T}` } },
      transaction: `/lista/${T}`,
      breadcrumbs: [{ data: { to: `/convite/${T}` } }],
      spans: [{ description: `GET /lista/${T}`, start_timestamp: 1.5 }],
    };
    const clean = scrubTokens(event);
    expect(JSON.stringify(clean)).not.toContain(T);
    expect(clean.spans[0]!.start_timestamp).toBe(1.5);
  });

  it("aguenta referência circular", () => {
    const event: Record<string, unknown> = { url: `/lista/${T}` };
    event.self = event;
    expect(scrubTokens(event).url).toBe("/lista/[token]");
  });
});
