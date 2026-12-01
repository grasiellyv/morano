import * as React from "react";
import { cn } from "cn";

type TileTone = "lilac" | "rose" | "peach" | "butter" | "mint" | "sky" | "magenta";

function Tile({
  tone = "lilac",
  size,
  className,
  children,
  ...props
}: React.ComponentProps<"span"> & { tone?: TileTone; size?: "sm" | "md" | "lg" }) {
  return (
    <span
      className={cn("tile", size === "sm" ? "tile-sm" : size === "lg" ? "tile-lg" : undefined, `t-${tone}`, className)}
      {...props}
    >
      {children}
    </span>
  );
}

export { Tile };
export type { TileTone };
