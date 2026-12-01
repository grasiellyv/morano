import * as React from "react";
import { cn } from "cn";

type AvTone = "blue" | "butter" | "violet" | "sage" | "orange" | "rose";

function Av({
  tone,
  initials,
  size,
  className,
  ...props
}: React.ComponentProps<"span"> & { tone?: AvTone; initials?: string; size?: "sm" | "md" | "lg" | "xs" }) {
  const sizeClass = size === "lg" ? "av-lg" : size === "sm" ? "av-sm" : size === "xs" ? "av-xs" : undefined;
  if (!tone || !initials) {
    return (
      <span
        className={cn("av", sizeClass, className)}
        style={{ background: "var(--wash)", color: "var(--ink-3)", border: "1px dashed rgba(23,19,28,.16)" }}
        {...props}
      >
        ?
      </span>
    );
  }
  return (
    <span className={cn("av", `av-${tone}`, sizeClass, className)} {...props}>
      {initials}
    </span>
  );
}

export { Av };
export type { AvTone };
