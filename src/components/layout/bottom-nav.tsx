"use client";

import { usePathname, useRouter } from "next/navigation";
import { TabBar } from "@/components/layout/tab-bar";
import { isNavItemActive } from "@/components/layout/nav-active";
import { TAB_BAR_NAV } from "@/components/layout/nav-items";

export function BottomNav() {
  const pathname = usePathname() ?? "";
  const router = useRouter();
  const activeHref =
    TAB_BAR_NAV.find(({ href }) => isNavItemActive(pathname, href))?.href ??
    (isNavItemActive(pathname, "/manutencao") ? "/casa" : TAB_BAR_NAV[0]!.href);
  const items = TAB_BAR_NAV.map(({ href, label, icon: Icon }) => ({
    id: href,
    label,
    icon: <Icon aria-hidden size={18} strokeWidth={1.75} />,
  }));
  return (
    <nav aria-label="Navegação principal" className="tabbar-fixed md:hidden">
      <TabBar active={activeHref} items={items} onNavigate={(id) => router.push(id)} />
    </nav>
  );
}
