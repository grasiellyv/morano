import Link from "next/link";

/**
 * Cabeçalho e alternador compartilhados pelas visões da Rotina
 * (Hoje / Semana em /rotina e Calendário em /rotina/calendario).
 */

export function RotinaHeader({ homeName, actions }: { homeName: string; actions?: React.ReactNode }) {
  return (
    <header className="rotina-head flex items-end justify-between gap-3 pb-3">
      <div className="min-w-0">
        <p className="eyebrow truncate" style={{ marginBottom: 5 }}>{homeName}</p>
        <h1 className="h1">Rotina</h1>
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </header>
  );
}

export type RotinaTab = "dia" | "semana" | "calendario";

const TABS: Array<{ key: RotinaTab; label: string }> = [
  { key: "dia", label: "Dia" },
  { key: "semana", label: "Semana" },
  { key: "calendario", label: "Mês" },
];

export function RotinaTabs({ active, hrefs }: { active: RotinaTab; hrefs: Record<RotinaTab, string> }) {
  return (
    <nav aria-label="Visões da rotina" className="seg seg-links">
      {TABS.map((t) => (
        <Link key={t.key} href={hrefs[t.key]} aria-current={t.key === active ? "page" : undefined}>
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

export function IconButton({
  label,
  onClick,
  href,
  dark = false,
  add = false,
  pressed,
  badge,
  children,
}: {
  label: string;
  onClick?: () => void;
  href?: string;
  dark?: boolean;
  /** Ação de criar/adicionar: fundo verde (token --add). */
  add?: boolean;
  pressed?: boolean;
  badge?: number;
  children: React.ReactNode;
}) {
  const style: React.CSSProperties = {
    position: "relative",
    width: 40,
    height: 40,
    borderRadius: 20,
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    background: add ? "var(--add)" : dark || pressed ? "var(--nav-active)" : "var(--card)",
    color: add ? "var(--add-foreground)" : dark || pressed ? "var(--nav-active-ink)" : "var(--foreground)",
    border: add || dark || pressed ? "none" : "1px solid var(--border)",
    cursor: "pointer",
  };
  const badgeEl =
    badge && badge > 0 ? (
      <span
        aria-hidden
        style={{
          position: "absolute",
          top: -2,
          right: -2,
          minWidth: 16,
          height: 16,
          borderRadius: 8,
          padding: "0 4px",
          background: "#D98A2B",
          color: "#2A1B12",
          fontSize: 10,
          fontWeight: 600,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {badge}
      </span>
    ) : null;

  if (href) {
    return (
      <Link href={href} aria-label={label} title={label} style={style}>
        {children}
        {badgeEl}
      </Link>
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      style={style}
    >
      {children}
      {badgeEl}
    </button>
  );
}

const svgProps = {
  width: 18,
  height: 18,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.75,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};

export function PlusIcon() {
  return (
    <svg {...svgProps} strokeWidth={1.75}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

/** Funil: "filtrar" sem confundir com configurações (engrenagem/sliders). */
export function FilterIcon() {
  return (
    <svg {...svgProps}>
      <path d="M4 5h16l-6 7.5V19l-4-2v-4.5z" />
    </svg>
  );
}
