import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { StateArt, type StateArtKey } from "./state-art";

type EmptyStateProps = {
  art?: StateArtKey;
  icon?: LucideIcon;
  title: string;
  description: string;
  action?: ReactNode;
  /** Tamanho da arte em px (padrão 120). */
  size?: number;
  /** Variante pequena, sem arte (substitui o EmptyCard). */
  compact?: boolean;
};

export function EmptyState({
  art,
  icon: Icon,
  title,
  description,
  action,
  size = 120,
  compact = false,
}: EmptyStateProps) {
  if (compact) {
    return (
      <div className="flex flex-col items-center gap-1 px-5 py-6 text-center">
        <p className="h2" style={{ fontSize: 17 }}>
          {title}
        </p>
        <p className="small max-w-sm">{description}</p>
        {action ? <div className="pt-2">{action}</div> : null}
      </div>
    );
  }
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
      {art ? (
        <StateArt name={art} size={size} />
      ) : Icon ? (
        <Icon aria-hidden className="text-muted-foreground size-8" />
      ) : null}
      <h2 className="h2">{title}</h2>
      <p className="small max-w-sm">{description}</p>
      {action ? <div className="pt-2">{action}</div> : null}
    </div>
  );
}
