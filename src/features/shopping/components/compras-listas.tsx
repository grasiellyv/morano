"use client";

import { useState, type CSSProperties } from "react";
import Link from "next/link";
import { Calendar, ShoppingCart } from "lucide-react";
import type { ShoppingCategory } from "@/features/shopping/queries-categories";
import type { ShoppingList } from "@/features/shopping/queries-lists";
import { MISSIONS, type Mission } from "@/features/shopping/schemas";
import { MissionFilter } from "@/features/shopping/components/mission-filter";
import { MissionSummary } from "@/features/shopping/components/mission-summary";
import { MissionHead } from "@/features/shopping/components/mission-head";
import { NamedListsSection } from "@/features/shopping/components/named-lists-section";

type ComprasListasProps = {
  lists: ShoppingList[];
  categories: ShoppingCategory[];
};

/** `MISSIONS` + grupo explícito para listas sem missão (nunca as esconde). */
type MissionGroupKey = Mission | "sem_missao";

/**
 * Agrupa por `list.mission`, na ordem fixa de `MISSIONS`, com um grupo
 * "sem missão" sempre por último quando existir — nunca descarta listas sem
 * missão (anti-objetivo deste plano, mesma regra de `compras-mercado.tsx`).
 */
function groupByMission(lists: ShoppingList[]): { key: MissionGroupKey; lists: ShoppingList[] }[] {
  const buckets = new Map<MissionGroupKey, ShoppingList[]>();
  for (const list of lists) {
    const key: MissionGroupKey = list.mission ?? "sem_missao";
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key)!.push(list);
  }
  const ordered: { key: MissionGroupKey; lists: ShoppingList[] }[] = [];
  for (const m of MISSIONS) {
    const group = buckets.get(m);
    if (group) ordered.push({ key: m, lists: group });
  }
  const noMission = buckets.get("sem_missao");
  if (noMission) ordered.push({ key: "sem_missao", lists: noMission });
  return ordered;
}

/** "1 lista" / "N listas" / "nenhuma lista" — pluralização real pedida no handoff (linha 78). */
function listsPhrase(n: number) {
  if (n === 0) return "nenhuma lista";
  return `${n} ${n === 1 ? "lista" : "listas"}`;
}

/**
 * Segmento "Listas" de `/compras`: promove `NamedListsSection` (listas
 * inteligentes existentes) para conteúdo principal, com filtro/contagem por
 * missão — aqui a contagem é de LISTAS, não de itens, diferente do segmento
 * Mercado (Task 8), que conta itens.
 */
export function ComprasListas({ lists, categories }: ComprasListasProps) {
  const [filterMission, setFilterMission] = useState<Mission | null>(null);

  // Contagem por missão para os chips — número de LISTAS por missão, não de itens.
  const missionCounts = MISSIONS.reduce<Record<Mission, number>>((acc, m) => {
    acc[m] = lists.filter((l) => l.mission === m).length;
    return acc;
  }, { abastecimento: 0, mes: 0, semana: 0, ocasiao: 0 });
  const missionsComLista = MISSIONS.filter((m) => missionCounts[m] > 0).length;

  const totalItensPendentes = lists.reduce((sum, l) => sum + l.items.length, 0);
  const allLabel = `${missionsComLista} ${missionsComLista === 1 ? "missão" : "missões"} · ${listsPhrase(lists.length)} · ${totalItensPendentes} ${totalItensPendentes === 1 ? "item pendente" : "itens pendentes"}`;
  const countForValue = filterMission ? missionCounts[filterMission] : 0;

  const filteredLists = filterMission ? lists.filter((l) => l.mission === filterMission) : lists;
  const listGroups = groupByMission(filteredLists);
  // MissionHead só aparece quando o filtro é "Tudo" e há mais de um grupo visível.
  const showGroupHeads = filterMission === null && listGroups.length > 1;

  return (
    <div className="space-y-5" data-testid="compras-listas">
      {/* Cabeçalho único de "Listas inteligentes" (h2 + descrição + "Nova lista") — as
          instâncias abaixo (por grupo de missão, ou a única no estado filtrado) usam
          `hideHeader`, senão o header/botão repetiria uma vez por grupo visível (e
          duplicaria `id="listas-inteligentes"` no DOM). Esta instância não renderiza
          cards próprios (`hideCards`): as listas de verdade aparecem nas instâncias
          abaixo, agrupadas pela missão certa. */}
      <NamedListsSection lists={[]} categories={categories} hideCards />

      <MissionFilter counts={missionCounts} totalCount={lists.length} value={filterMission} onChange={setFilterMission} />
      <MissionSummary value={filterMission} allLabel={allLabel} countForValue={countForValue} />

      {showGroupHeads ? (
        <div className="space-y-5">
          {listGroups.map((group) => (
            <div key={group.key}>
              {group.key === "sem_missao" ? (
                <div className="mhead">
                  <i className="mhead-dot" style={{ "--dot": "var(--ink-3)" } as CSSProperties} />
                  <span className="mhead-label">Sem missão</span>
                  <i className="mhead-line" />
                  <span className="mhead-count">{group.lists.length}</span>
                </div>
              ) : (
                <MissionHead mission={group.key} count={group.lists.length} />
              )}
              <NamedListsSection lists={group.lists} categories={categories} hideHeader />
            </div>
          ))}
        </div>
      ) : (
        <NamedListsSection lists={filteredLists} categories={categories} hideHeader />
      )}

      {/* Rodapé: "Evento com lista" não tem rota própria hoje (EventForm só existe
          embutido na tela Rotina) — linka para /rotina em vez de inventar roteamento
          fora do escopo desta frente. */}
      <div className="flex gap-2">
        <Link href="/rotina" className="btn btn-line flex-1">
          <Calendar size={17} strokeWidth={1.75} aria-hidden />
          Evento com lista
        </Link>
        <Link href="/compras/modo" className="btn btn-dark flex-1">
          <ShoppingCart size={17} strokeWidth={1.75} aria-hidden />
          Modo mercado
        </Link>
      </div>
    </div>
  );
}
