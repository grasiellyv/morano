"use client";

import { useState } from "react";
import { Plus } from "lucide-react";
import type { ShoppingItem } from "@/features/shopping/queries";
import type { ShoppingCategory } from "@/features/shopping/queries-categories";
import type { ShoppingList as ShoppingListType } from "@/features/shopping/queries-lists";
import type { HistoryProduct } from "@/features/shopping/dedupe";
import type { SuggestionSources } from "@/features/shopping/suggest";
import { AddItemForm } from "@/features/shopping/components/add-item-form";
import { ShareListButton } from "@/features/shopping/components/share-list-dialog";
import { UpdatedAgo } from "@/features/shopping/components/live-updates";
import { AVATAR_PALETTE, getInitial } from "@/features/members/avatar-palette";
import { ComprasListas } from "@/features/shopping/components/compras-listas";
import { ComprasMercado } from "@/features/shopping/components/compras-mercado";
import { Sheet, SheetContent, SheetTrigger } from "@/components/ui/sheet";

type Props = {
  pending: ShoppingItem[];
  purchased: ShoppingItem[];
  categories: ShoppingCategory[];
  rooms: { id: string; name: string }[];
  lists: ShoppingListType[];
  /** Moradores da casa (iniciais no cabeçalho). */
  members: { name: string | null }[];
  lastUpdatedAt: string | null;
  /** Link público de visualização ativo (null = nenhum). */
  shareToken: string | null;
  canShare: boolean;
  history: HistoryProduct[];
};

type Segment = "listas" | "mercado";

/**
 * Shell de `/compras`: cabeçalho + sheet de novo item + segmented control
 * (`.seg`) roteando entre `ComprasListas` (Task 9) e `ComprasMercado` (Task
 * 8). O agrupamento por categoria, os filtros de missão e as seções de
 * histórico/comprados antigos vivem agora dentro de cada segmento.
 */
export function ShoppingList({ pending, purchased, categories, rooms, lists, members, lastUpdatedAt, shareToken, canShare, history }: Props) {
  const [segment, setSegment] = useState<Segment>("listas");
  const [sheetOpen, setSheetOpen] = useState(false);

  // Autocomplete: tudo que a casa já usou — listas nomeadas, lista atual e histórico de compras.
  const sources: SuggestionSources = {
    categories,
    home: [
      ...lists.flatMap((l) => l.items).map((i) => ({ name: i.name, category_id: i.category_id, unit: i.unit })),
      ...pending.map((i) => ({ name: i.name, category_id: i.category_id, unit: i.unit })),
      ...purchased.map((i) => ({ name: i.name, category_id: i.category_id, unit: i.unit })),
      ...history.map((h) => ({ name: h.name, category_id: h.category_id, unit: h.unit })),
    ],
  };

  return (
    <div className="space-y-5">
      {/* Cabeçalho */}
      <header>
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-[11.5px] font-medium uppercase tracking-[0.04em]" style={{ color: "var(--muted-foreground)" }}>
              Compras
            </p>
            <h1 style={{ fontSize: 24, fontWeight: 400, letterSpacing: "-0.4px", lineHeight: 1.2 }}>Lista da casa</h1>
          </div>
          <div className="flex items-center gap-2">
            {canShare ? <ShareListButton token={shareToken} /> : null}
            <Sheet open={sheetOpen} onOpenChange={setSheetOpen}>
              <SheetTrigger className="ibtn" aria-label="Adicionar item">
                <Plus size={18} strokeWidth={2.2} aria-hidden />
              </SheetTrigger>
              <SheetContent aria-describedby={undefined}>
                <AddItemForm
                  categories={categories}
                  rooms={rooms}
                  sources={sources}
                  pendingItems={pending}
                  onSuccess={() => setSheetOpen(false)}
                />
              </SheetContent>
            </Sheet>
          </div>
        </div>
        <div className="mt-2 flex items-center gap-3">
          <p className="flex-1 text-[12.5px]" style={{ color: "var(--muted-foreground)" }}>
            Atualizada <UpdatedAgo iso={lastUpdatedAt} />
          </p>
          <div className="flex items-center" role="img" aria-label={`Moradores: ${members.map((m) => m.name ?? "Morador").join(", ")}`}>
            {members.slice(0, 5).map((m, i) => {
              const palette = AVATAR_PALETTE[i % AVATAR_PALETTE.length]!;
              return (
                <span
                  key={i}
                  aria-hidden
                  title={m.name ?? "Morador"}
                  className="flex size-7 items-center justify-center rounded-full text-[11.5px] font-semibold"
                  style={{ background: palette.bg, color: palette.color, boxShadow: "0 0 0 2px var(--background)", marginLeft: i > 0 ? -6 : 0 }}
                >
                  {getInitial(m.name)}
                </span>
              );
            })}
          </div>
        </div>
      </header>

      {/* Segmented control: Listas / Mercado */}
      <div className="seg">
        <button
          type="button"
          data-on={segment === "listas" ? "1" : "0"}
          aria-pressed={segment === "listas"}
          onClick={() => setSegment("listas")}
        >
          Listas
        </button>
        <button
          type="button"
          data-on={segment === "mercado" ? "1" : "0"}
          aria-pressed={segment === "mercado"}
          onClick={() => setSegment("mercado")}
        >
          Mercado
        </button>
      </div>

      {segment === "listas" ? (
        <ComprasListas lists={lists} categories={categories} />
      ) : (
        <ComprasMercado pending={pending} purchased={purchased} categories={categories} history={history} members={members} />
      )}
    </div>
  );
}
