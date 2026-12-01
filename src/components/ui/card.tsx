import * as React from "react";
import { cn } from "cn";

function Card({
  className,
  variant = "default",
  ...props
}: React.ComponentProps<"div"> & { variant?: "default" | "flat" | "inset" }) {
  const variantClass = variant === "flat" ? "flat" : variant === "inset" ? "inset" : "card";
  return <div data-slot="card" className={cn(variantClass, className)} {...props} />;
}

export { Card };
