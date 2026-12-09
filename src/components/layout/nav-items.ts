import {
  CalendarCheck,
  House,
  UserRound,
  ShoppingBasket,
  Sofa,
  type LucideIcon,
} from "lucide-react";

export type NavItem = {
  href: "/inicio" | "/rotina" | "/casa" | "/compras" | "/perfil";
  label: string;
  icon: LucideIcon;
};

export const PRIMARY_NAV: readonly NavItem[] = [
  { href: "/inicio", label: "Início", icon: House },
  { href: "/rotina", label: "Rotina", icon: CalendarCheck },
  { href: "/compras", label: "Compras", icon: ShoppingBasket },
  { href: "/casa", label: "Casa", icon: Sofa },
];

/** Itens da TabBar mobile (ver tab-bar.tsx) — PRIMARY_NAV + Perfil, que no desktop já é alcançado via ACCOUNT_NAV. */
export const TAB_BAR_NAV: readonly NavItem[] = [
  ...PRIMARY_NAV,
  { href: "/perfil", label: "Perfil", icon: UserRound },
];

/** Conta da pessoa (antes: Configurações + Perfil, páginas separadas). */
export const ACCOUNT_NAV: {
  href: "/perfil";
  label: "Minha conta";
  icon: LucideIcon;
} = {
  href: "/perfil",
  label: "Minha conta",
  icon: UserRound,
};
