// Convite e lista pública levam o token de acesso na URL: não pode sair para o Sentry.
const PATTERNS = [
  /((?:\/|%2F)(?:lista|convite)(?:\/|%2F))[^/?#&%\s"']+/gi,
  /(token=(?:eq\.)?)[^&\s"']+/gi,
];

/** Mascara tokens em todas as strings do evento (URL, transação, breadcrumbs, spans). Altera no lugar. */
export function scrubTokens<T>(value: T, seen = new WeakSet<object>()): T {
  if (typeof value === "string") {
    return PATTERNS.reduce((s, re) => s.replace(re, "$1[token]"), value as string) as T;
  }
  if (value !== null && typeof value === "object" && !seen.has(value)) {
    seen.add(value);
    const record = value as Record<string, unknown>;
    for (const key of Object.keys(record)) {
      const clean = scrubTokens(record[key], seen);
      if (clean !== record[key]) record[key] = clean;
    }
  }
  return value;
}
