import type { ReactNode } from "react";
import { Logo } from "@/components/brand/logo";

export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <main className="auth-page">
      <div className="auth-col">
        <div className="auth-logo">
          <Logo size="lg" />
        </div>
        {children}
      </div>
    </main>
  );
}
