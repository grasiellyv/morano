import { AirVent, Flame, Microwave, Package, Refrigerator, Tv, Utensils, WashingMachine, type LucideIcon } from "lucide-react";
import type { ApplianceCategory } from "../schemas";

const ICONS: Record<ApplianceCategory, LucideIcon> = {
  geladeira: Refrigerator,
  maquina_lavar: WashingMachine,
  ar_condicionado: AirVent,
  micro_ondas: Microwave,
  fogao: Flame,
  televisao: Tv,
  lava_loucas: Utensils,
  outro: Package,
};

export function ApplianceIcon({ category, size = 20 }: { category: ApplianceCategory; size?: number }) {
  const Icon = ICONS[category];
  return <Icon aria-hidden size={size} strokeWidth={1.75} />;
}
