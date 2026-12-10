import { requireUser } from "@/lib/auth/require-user";
import { Logo } from "@/components/brand/logo";

export default async function OnboardingLayout({ children }: { children: React.ReactNode }) {
  await requireUser();

  return (
    <div className="ob-page">
      <div className="ob-logo">
        <Logo size="sm" />
      </div>
      {children}
    </div>
  );
}
