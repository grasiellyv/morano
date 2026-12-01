import * as React from "react";
import { cn } from "cn";

type PillTone = "lilac" | "rose" | "peach" | "butter" | "mint" | "sky";

function Pill({
  tone,
  line,
  dot,
  className,
  children,
  ...props
}: React.ComponentProps<"span"> & { tone?: PillTone; line?: boolean; dot?: boolean }) {
  return (
    <span className={cn("pill", line ? "pill-line" : tone ? `pill-${tone}` : undefined, className)} {...props}>
      {dot && <i className="dt" />}
      {children}
    </span>
  );
}

export { Pill };
export type { PillTone };
