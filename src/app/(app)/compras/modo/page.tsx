import type { Metadata } from "next";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/require-user";
import { getShoppingItems } from "@/features/shopping/queries";
import { getCategories } from "@/features/shopping/queries-categories";
import { ShoppingMode } from "@/features/shopping/components/shopping-mode";

export const metadata: Metadata = { title: "Modo Compra" };

export default async function Page() {
  const { id: userId } = await requireUser();
  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("current_home_id")
    .eq("id", userId)
    .maybeSingle();
  const homeId = profile?.current_home_id ?? null;

  const [items, categories] = await Promise.all([
    homeId ? getShoppingItems(supabase, homeId) : Promise.resolve({ pending: [], purchased: [] }),
    homeId ? getCategories(supabase, homeId) : Promise.resolve([]),
  ]);

  // `ShoppingMode` já tem seu próprio botão de fechar (`.mm-close`, canto superior
  // esquerdo) para voltar a `/compras` — uma segunda faixa clara "← Lista / Modo
  // compra" aqui duplicava essa ação e destoava do fundo escuro da tela abaixo.
  return (
    <ShoppingMode
      pending={items.pending}
      purchased={items.purchased}
      categories={categories}
    />
  );
}
