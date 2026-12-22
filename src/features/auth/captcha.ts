/** Campo do formulário que carrega o token do Cloudflare Turnstile. */
export const CAPTCHA_FIELD = "cf-turnstile-response";

/** Token do captcha enviado pelo formulário, ou `undefined` quando não há. */
export function captchaTokenFrom(formData: FormData): string | undefined {
  const value = formData.get(CAPTCHA_FIELD);
  return typeof value === "string" && value.length > 0 ? value : undefined;
}
