"use client";

import { useDeferredValue, useState, type CSSProperties } from "react";
import Link from "next/link";
import { Search, Settings, ShoppingBasket, ShoppingCart, X } from "lucide-react";
import type { ShoppingItem } from "@/features/shopping/queries";
import type { ShoppingCategory } from "@/features/shopping/queries-categories";
import type { HistoryProduct } from "@/features/shopping/dedupe";
import { MISSIONS, type Mission } from "@/features/shopping/schemas";
import { ShoppingItemRow } from "@/features/shopping/components/shopping-item-row";
import { MissionFilter } from "@/features/shopping/components/mission-filter";
import { MissionSummary } from "@/features/shopping/components/mission-summary";
import { MissionHead } from "@/features/shopping/components/mission-head";
import { HistoryRecover } from "@/features/shopping/components/history-recover";
import { ManageCategoriesDialog } from "@/features/shopping/components/manage-categories-dialog";
import { ConfirmDialog } from "@/components/feedback/confirm-dialog";
import { EmptyState } from "@/components/feedback/empty-state";
import { CategoryIcon } from "@/features/shopping/category-icon";
import { Pill } from "@/components/ui/pill";
import { Input } from "@/components/ui/input";
import { clearPurchased } from "@/features/shopping/actions";
import { initialFormState } from "@/features/auth/form-state";

type ComprasMercadoProps = {
  pending: ShoppingItem[];
  purchased: ShoppingItem[];
  categories: ShoppingCategory[];
  history: HistoryProduct[];
  /** Moradores da casa — para a pill "compartilhada com N" (contagem real, não proxy). */
  members?: { name: string | null }[];
};

/** `MISSIONS` + grupo explícito para itens sem missão (nunca os esconde). */
type MissionGroupKey = Mission | "sem_missao";

/**
 * Agrupa por `item.mission`, na ordem fixa de `MISSIONS`, com um grupo
 * "sem missão" sempre por último quando existir — nunca descarta itens sem
 * missão (anti-objetivo deste plano).
 */
function groupByMission(items: ShoppingItem[]): { key: MissionGroupKey; items: ShoppingItem[] }[] {
  const buckets = new Map<MissionGroupKey, ShoppingItem[]>();
  for (const item of items) {
    const key: MissionGroupKey = item.mission ?? "sem_missao";
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key)!.push(item);
  }
  const ordered: { key: MissionGroupKey; items: ShoppingItem[] }[] = [];
  for (const m of MISSIONS) {
    const group = buckets.get(m);
    if (group) ordered.push({ key: m, items: group });
  }
  const noMission = buckets.get("sem_missao");
  if (noMission) ordered.push({ key: "sem_missao", items: noMission });
  return ordered;
}

/**
 * Segmento "Mercado" de `/compras`: itens para riscar enquanto se está
 * comprando, agrupados por missão (por que se está comprando) com a
 * categoria como filtro secundário. Também abriga `HistoryRecover` e a
 * seção de comprados, movidos da antiga `shopping-list.tsx`.
 */
export function ComprasMercado({ pending, purchased, categories, history, members = [] }: ComprasMercadoProps) {
  const [filterMission, setFilterMission] = useState<Mission | null>(null);
  const [filterCategoryId, setFilterCategoryId] = useState<string | null>(null);
  const [categoriesOpen, setCategoriesOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const deferredQuery = useDeferredValue(searchQuery);

  const allItems = [...pending, ...purchased];

  function matchesFilters(item: ShoppingItem) {
    if (filterMission && item.mission !== filterMission) return false;
    if (filterCategoryId && item.category_id !== filterCategoryId) return false;
    if (deferredQuery && !item.name.toLowerCase().includes(deferredQuery.toLowerCase())) return false;
    return true;
  }

  const filteredPending = pending.filter(matchesFilters);
  const filteredPurchased = purchased.filter(matchesFilters);

  // Contagem por missão para os chips — só pendentes, como no protótipo.
  const missionCounts = MISSIONS.reduce<Record<Mission, number>>((acc, m) => {
    acc[m] = pending.filter((i) => i.mission === m).length;
    return acc;
  }, { abastecimento: 0, mes: 0, semana: 0, ocasiao: 0 });
  const missionsComItem = MISSIONS.filter((m) => missionCounts[m] > 0).length;

  // Consistente com o chip "Tudo" do MissionFilter (que também conta só pendentes).
  const totalPendentes = pending.length;
  const allLabel = `${missionsComItem} ${missionsComItem === 1 ? "missão" : "missões"} · ${totalPendentes} ${totalPendentes === 1 ? "item pendente" : "itens pendentes"}`;
  const countForValue = filterMission ? missionCounts[filterMission] : 0;

  // Categorias relevantes no recorte atual (respeita o filtro de missão), filtro secundário.
  const relevantItems = filterMission ? allItems.filter((i) => i.mission === filterMission) : allItems;
  const activeCategories = categories.filter((cat) => relevantItems.some((item) => item.category_id === cat.id));

  const pendingGroups = groupByMission(filteredPending);
  // MissionHead só aparece quando o filtro é "Tudo" e há mais de um grupo visível.
  const showGroupHeads = filterMission === null && pendingGroups.length > 1;

  const isEmpty = filteredPending.length === 0 && filteredPurchased.length === 0;

  return (
    <div className="space-y-5" data-testid="compras-mercado">
      <MissionFilter counts={missionCounts} totalCount={pending.length} value={filterMission} onChange={setFilterMission} />
      <MissionSummary value={filterMission} allLabel={allLabel} countForValue={countForValue} />

      {pending.length > 0 || purchased.length > 0 ? (
        <div className="relative">
          <Search size={16} aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            className="pl-9"
            placeholder="Buscar na lista…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Buscar na lista"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => setSearchQuery("")}
              className="absolute right-3 top-1/2 inline-flex -translate-y-1/2 text-muted-foreground"
              aria-label="Limpar busca"
            >
              <X size={16} aria-hidden />
            </button>
          ) : null}
        </div>
      ) : null}

      {pending.length > 0 || purchased.length > 0 ? (
        <div className="flex flex-wrap items-center gap-2">
          <Pill tone="butter">
            <ShoppingBasket size={13} strokeWidth={1.75} aria-hidden />
            {pending.length} {pending.length === 1 ? "pendente" : "pendentes"}
          </Pill>
          {members.length > 1 ? <Pill line>{`compartilhada com ${members.length}`}</Pill> : null}
        </div>
      ) : null}

      <Link href="/compras/modo" className="btn btn-dark btn-block">
        <ShoppingCart size={17} strokeWidth={1.75} aria-hidden />
        Abrir modo mercado
      </Link>

      {/* Filtro secundário por categoria — combina com o filtro de missão (E lógico). */}
      {activeCategories.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          <button type="button" className="mchip" data-on={filterCategoryId === null ? "1" : "0"} onClick={() => setFilterCategoryId(null)}>
            Todas
          </button>
          {activeCategories.map((cat) => (
            <button
              key={cat.id}
              type="button"
              className="mchip"
              data-on={filterCategoryId === cat.id ? "1" : "0"}
              onClick={() => setFilterCategoryId(filterCategoryId === cat.id ? null : cat.id)}
            >
              <CategoryIcon icon={cat.icon} size={14} />
              {cat.name}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setCategoriesOpen(true)}
            aria-label="Gerenciar categorias"
            className="ibtn-plain"
          >
            <Settings size={15} strokeWidth={1.75} aria-hidden />
          </button>
        </div>
      ) : null}

      {/* Pendentes — agrupados por missão, não mais por categoria. */}
      {pendingGroups.length > 0 ? (
        <section className="space-y-5">
          {pendingGroups.map((group) => (
            <div key={group.key}>
              {showGroupHeads ? (
                group.key === "sem_missao" ? (
                  <div className="mhead">
                    <i className="mhead-dot" style={{ "--dot": "var(--ink-3)" } as CSSProperties} />
                    <span className="mhead-label">Sem missão</span>
                    <i className="mhead-line" />
                    <span className="mhead-count">{group.items.length}</span>
                  </div>
                ) : (
                  <MissionHead mission={group.key} count={group.items.length} />
                )
              ) : null}
              <div className="space-y-2">
                {group.items.map((item) => (
                  <ShoppingItemRow key={item.id} item={item} categories={categories} />
                ))}
              </div>
            </div>
          ))}
        </section>
      ) : null}

      <HistoryRecover products={history} pendingNames={pending.map((i) => i.name)} categories={categories} />

      {/* Comprados */}
      {filteredPurchased.length > 0 ? (
        <section>
          <div className="mb-3 flex items-center gap-2">
            <h2 style={{ fontSize: 14, fontWeight: 600, color: "var(--muted-foreground)" }}>
              Comprados ({filteredPurchased.length})
            </h2>
            <ConfirmDialog
              trigger={
                <button type="button" className="text-xs text-muted-foreground hover:text-destructive">
                  Limpar todos
                </button>
              }
              title="Limpar itens comprados"
              description="Remove todos os itens marcados como comprados. Esta ação não pode ser desfeita."
              confirmLabel="Limpar"
              destructive
              onConfirm={async () => {
                const result = await clearPurchased(initialFormState, new FormData());
                if (result.status === "error") throw new Error(result.message ?? "Erro ao limpar.");
              }}
            />
          </div>
          <div className="space-y-2">
            {filteredPurchased.map((item) => (
              <ShoppingItemRow key={item.id} item={item} categories={categories} />
            ))}
          </div>
        </section>
      ) : null}

      {isEmpty ? <EmptyState art="mercado" title="Lista vazia" description="Adicione itens para começar." /> : null}

      <ManageCategoriesDialog categories={categories} open={categoriesOpen} onClose={() => setCategoriesOpen(false)} />
    </div>
  );
}
