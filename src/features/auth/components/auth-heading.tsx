import type { ReactNode } from "react";

export function AuthHeading({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mb-7 space-y-2">
      <h1 className="h1">{title}</h1>
      {children ? <p className="small">{children}</p> : null}
    </div>
  );
}

export const authLinkClass = "auth-link";
