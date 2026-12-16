/** Situação da garantia de um equipamento, sempre em relação ao "hoje" da casa (yyyy-mm-dd). */
export type WarrantyStatus =
  | { kind: "none" }
  | { kind: "active"; label: string }
  | { kind: "expiring"; label: string; days: number }
  | { kind: "expired"; label: string };

/** A partir de quantos dias do fim a garantia passa a pedir atenção. */
export const WARRANTY_WARNING_DAYS = 30;

function utcDay(date: string): number {
  return Date.parse(`${date}T00:00:00Z`);
}

export function warrantyStatus(warrantyUntil: string | null, today: string): WarrantyStatus {
  if (!warrantyUntil) return { kind: "none" };
  const days = Math.round((utcDay(warrantyUntil) - utcDay(today)) / 86_400_000);
  if (days < 0) return { kind: "expired", label: "Fora da garantia" };
  if (days === 0) return { kind: "expiring", days, label: "Garantia acaba hoje" };
  if (days === 1) return { kind: "expiring", days, label: "Garantia acaba amanhã" };
  if (days <= WARRANTY_WARNING_DAYS) return { kind: "expiring", days, label: `Garantia acaba em ${days} dias` };
  return { kind: "active", label: "Na garantia" };
}

/** "2027-03-05" → "5 de mar. de 2027". */
export function formatDate(date: string): string {
  return new Intl.DateTimeFormat("pt-BR", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(
    new Date(utcDay(date)),
  );
}
