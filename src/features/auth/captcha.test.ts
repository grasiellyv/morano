import { describe, expect, it } from "vitest";
import { CAPTCHA_FIELD, captchaTokenFrom } from "./captcha";

describe("captchaTokenFrom", () => {
  it("devolve o token do campo do Turnstile", () => {
    const fd = new FormData();
    fd.set(CAPTCHA_FIELD, "tok-123");
    expect(captchaTokenFrom(fd)).toBe("tok-123");
  });

  it("sem campo ou com campo vazio devolve undefined", () => {
    expect(captchaTokenFrom(new FormData())).toBeUndefined();
    const fd = new FormData();
    fd.set(CAPTCHA_FIELD, "");
    expect(captchaTokenFrom(fd)).toBeUndefined();
  });
});
