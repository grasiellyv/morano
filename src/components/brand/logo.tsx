import { cn } from "@/lib/utils";

const SIZES = { sm: 18, md: 22, lg: 40 } as const;

export function Logo({
  size = "md",
  className,
}: {
  size?: keyof typeof SIZES;
  className?: string;
}) {
  const px = SIZES[size];
  const markSize = px * 1.25;
  return (
    <span
      role="img"
      aria-label="MORANO"
      className={cn("inline-flex items-center gap-[7px]", className)}
    >
      <span style={{ position: "relative", width: markSize, height: markSize, display: "block", flexShrink: 0 }}>
        <i style={{ position: "absolute", left: 0, top: markSize * 0.12, width: markSize * 0.62, height: markSize * 0.62, borderRadius: "50%", background: "var(--fog-lilac)", mixBlendMode: "multiply" }} />
        <i style={{ position: "absolute", left: markSize * 0.2, top: markSize * 0.3, width: markSize * 0.66, height: markSize * 0.66, borderRadius: "50%", background: "var(--fog-rose)", mixBlendMode: "multiply" }} />
        <i style={{ position: "absolute", left: markSize * 0.42, top: markSize * 0.04, width: markSize * 0.58, height: markSize * 0.58, borderRadius: "50%", background: "var(--fog-butter)", mixBlendMode: "multiply" }} />
      </span>
      <span
        style={{
          fontFamily: "var(--font-display)",
          fontWeight: 600,
          fontSize: px,
          letterSpacing: "-.055em",
          lineHeight: 1,
          color: "var(--ink)",
        }}
      >
        morano
      </span>
    </span>
  );
}
