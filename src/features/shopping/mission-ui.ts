import { Box, Calendar, ShoppingBasket, CalendarPlus, type LucideIcon } from "lucide-react";
import type { Mission } from "@/features/shopping/schemas";
import type { PillTone } from "@/components/ui/pill";

export const MISSION_TONE: Record<Mission, PillTone> = {
  abastecimento: "butter", mes: "peach", semana: "mint", ocasiao: "lilac",
};
export const MISSION_DOT: Record<Mission, string> = {
  abastecimento: "#D9A81C", mes: "#DE7C38", semana: "#3F8A5B", ocasiao: "#8B6FD4",
};
export const MISSION_ICON: Record<Mission, LucideIcon> = {
  abastecimento: Box, mes: Calendar, semana: ShoppingBasket, ocasiao: CalendarPlus,
};
export const MISSION_HINT: Record<Mission, string> = {
  abastecimento: "repõe o que está acabando dentro de casa",
  mes: "a compra grande, uma vez por mês",
  semana: "o que não dura a semana: pão, fruta, leite",
  ocasiao: "evento ou visita — some quando acaba",
};
