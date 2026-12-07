"use client";

import { useState, type CSSProperties } from "react";
import { useRouter } from "next/navigation";
import { toast } from "sonner";
import { X, Check, ArrowLeft } from "lucide-react";
import type { ShoppingItem } from "@/features/shopping/queries";
import type { ShoppingCategory } from "@/features/shopping/queries-categories";
import { togglePurchased, finalizarCompra } from "@/features/shopping/actions";
import { initialFormState } from "@/features/auth/form-state";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/feedback/confirm-dialog";
import { MISSIONS, MISSION_LABELS, type Mission } from "@/features/shopping/schemas";
import { MISSION_DOT } from "@/features/shopping/mission-ui";

type Unit = ShoppingItem["unit"];
const UNIT_LABELS: Record<Unit, string> = {
  un: "un", kg: "kg", g: "g", l: "l", ml: "ml", pacote: "pacote", caixa: "caixa",
};

type Props = {
  pending: ShoppingItem[];
  purchased: ShoppingItem[];
  categories: ShoppingCategory[];
};

// Cor da missão vai por custom property: o CSS (.mm-mchip .dt / .mm-tag .dt) lê --dot.
const dotVar = (color: string) => ({ "--dot": color }) as CSSProperties;

/**
 * Ordena por `MISSIONS`, com itens sem missão (`mission === null`) sempre
 * por último — nunca os esconde (ver "Pontos a decidir" nº6 do design doc:
 * um item sem missão deve continuar visível em "Tudo", nunca sumir).
 */
function sortByMission(items: ShoppingItem[]): ShoppingItem[] {
  const buckets = new Map<Mission | "sem_missao", ShoppingItem[]>();
  for (const item of items) {
    const key: Mission | "sem_missao" = item.mission ?? "sem_missao";
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key)!.push(item);
  }
  const ordered: ShoppingItem[] = [];
  for (const m of MISSIONS) {
    const group = buckets.get(m);
    if (group) ordered.push(...group);
  }
  const noMission = buckets.get("sem_missao");
  if (noMission) ordered.push(...noMission);
  return ordered;
}

/**
 * Tela cheia "modo mercado" (`/compras/modo`) — uso com uma mão, no
 * supermercado, sem distração. Tem seu PRÓPRIO filtro de missão: estado
 * local (`filterMission`), nunca recebido via props, independente do
 * filtro do segmento "Mercado" de `/compras` (Tarefa 8) — navegar para
 * esta tela sempre começa em "tudo", sem herdar nem compartilhar estado.
 */
export function ShoppingMode({ pending, purchased }: Props) {
  const router = useRouter();
  const [filterMission, setFilterMission] = useState<Mission | null>(null);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [finalizando, setFinalizando] = useState(false);

  const allItems = [...pending, ...purchased];
  // Contador e barra de progresso recalculam sobre o escopo filtrado, não o total.
  const scopedItems = filterMission ? allItems.filter((i) => i.mission === filterMission) : allItems;
  const scopedPending = sortByMission(scopedItems.filter((i) => !i.is_purchased));
  const scopedPurchased = scopedItems.filter((i) => i.is_purchased);

  const purchasedCount = scopedPurchased.length;
  const totalCount = scopedItems.length;
  const progress = totalCount > 0 ? Math.round((purchasedCount / totalCount) * 100) : 0;

  // Contagem por missão para os chips — só pendentes, como no segmento Mercado.
  const missionCounts = MISSIONS.reduce<Record<Mission, number>>((acc, m) => {
    acc[m] = pending.filter((i) => i.mission === m).length;
    return acc;
  }, { abastecimento: 0, mes: 0, semana: 0, ocasiao: 0 });

  const title = filterMission ? MISSION_LABELS[filterMission] : "Mercado do mês";

  async function handleToggle(item: ShoppingItem) {
    setTogglingId(item.id);
    const fd = new FormData();
    fd.append("id", item.id);
    fd.append("is_purchased", String(!item.is_purchased));
    const result = await togglePurchased(initialFormState, fd);
    if (result.status === "error") toast.error(result.message ?? "Erro ao atualizar item");
    setTogglingId(null);
  }

  async function handleFinalize() {
    setFinalizando(true);
    const result = await finalizarCompra(initialFormState, new FormData());
    setFinalizando(false);
    if (result.status === "error") {
      toast.error(result.message ?? "Erro ao finalizar compra");
    } else {
      toast.success(result.message ?? "Compra finalizada!");
      router.push("/compras");
    }
  }

  function renderItem(item: ShoppingItem) {
    const done = item.is_purchased;
    return (
      <button
        key={item.id}
        type="button"
        className="mm-item"
        data-done={done ? "1" : "0"}
        onClick={() => handleToggle(item)}
        disabled={togglingId === item.id}
        aria-label={`${done ? "Desmarcar" : "Marcar"} ${item.name} como comprado`}
      >
        <span className="mm-check" aria-hidden>
          {done ? (
            <svg viewBox="0 0 12 12" width={14} height={14} fill="none" stroke="#0E0C12" strokeWidth={1.75}>
              <path d="M2 6l3 3 5-5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          ) : null}
        </span>
        <div className="min-w-0 flex-1">
          <span className="mm-name">{item.name}</span>
          <span className="mm-sub">
            {item.quantity} {UNIT_LABELS[item.unit]}
            {item.notes ? ` · ${item.notes}` : ""}
          </span>
        </div>
        {item.priority === "urgente" ? (
          <span style={{ flexShrink: 0, borderRadius: 6, background: "#ef4444", color: "#fff", padding: "2px 7px", fontSize: 11, fontWeight: 600 }}>!</span>
        ) : null}
        {/* Etiqueta de missão: só com o filtro "tudo" — quando filtrado, o título já diz a missão (ruling do design doc). */}
        {filterMission === null && item.mission ? (
          <span className="mm-tag">
            <i className="dt" style={dotVar(MISSION_DOT[item.mission])} />
            {MISSION_LABELS[item.mission]}
          </span>
        ) : null}
      </button>
    );
  }

  return (
    <div style={{ background: "#111017", color: "#fff", display: "flex", flexDirection: "column", minHeight: "100dvh", paddingBottom: 90 }}>
      <div className="mm-top">
        <button type="button" className="mm-close" aria-label="Fechar modo mercado" onClick={() => router.push("/compras")}>
          <X size={20} strokeWidth={1.75} aria-hidden />
        </button>
        <div className="min-w-0 flex-1">
          <p className="mm-eyebrow">modo mercado</p>
          <h1 className="mm-title">{title}</h1>
        </div>
        <span className="mm-count">{`${purchasedCount} / ${totalCount}`}</span>
      </div>

      <div role="group" aria-label="Filtrar por missão" className="mm-miss">
        <button
          type="button"
          className="mm-mchip"
          data-on={filterMission === null ? "1" : "0"}
          aria-pressed={filterMission === null}
          onClick={() => setFilterMission(null)}
        >
          <span>Tudo</span> <b className="mcnt">{pending.length}</b>
        </button>
        {MISSIONS.map((m) => {
          const on = filterMission === m;
          return (
            <button
              key={m}
              type="button"
              className="mm-mchip"
              data-on={on ? "1" : "0"}
              aria-pressed={on}
              style={dotVar(MISSION_DOT[m])}
              onClick={() => setFilterMission(on ? null : m)}
            >
              <i className="dt" />
              <span>{MISSION_LABELS[m]}</span> <b className="mcnt">{missionCounts[m]}</b>
            </button>
          );
        })}
      </div>

      <div style={{ padding: "0 22px 14px" }}>
        <div style={{ height: 3, borderRadius: 2, background: "rgba(255,255,255,.12)", overflow: "hidden" }}>
          <div
            style={{
              height: "100%", borderRadius: 2,
              background: "#C9F5CE",
              width: `${progress}%`,
              transition: "width .5s var(--ease)",
            }}
          />
        </div>
      </div>

      {/* 210px de padding inferior: espaço para o rodapé fixo (.mm-foot, ~100px de
          altura, levantado 92px do fundo para não ficar atrás do BottomNav) não
          cobrir o último item ao rolar até o final. */}
      <div style={{ flex: 1, padding: "0 22px 210px", overflowY: "auto" }}>
        {scopedItems.length === 0 ? (
          <p style={{ textAlign: "center", color: "rgba(255,255,255,.4)", marginTop: 48, fontSize: 15 }}>
            Lista vazia
          </p>
        ) : (
          <>
            {scopedPending.map(renderItem)}
            {scopedPurchased.length > 0 ? (
              <>
                <p style={{ fontSize: 9.5, fontWeight: 750, letterSpacing: ".1em", textTransform: "uppercase", color: "rgba(255,255,255,.32)", margin: "18px 0 8px" }}>
                  {`no carrinho · ${scopedPurchased.length}`}
                </p>
                {scopedPurchased.map(renderItem)}
              </>
            ) : null}
          </>
        )}
      </div>

      {/* Rodapé fixo — classe `.mm-foot` (position:fixed, offset acima do BottomNav). */}
      <div className="mm-foot">
        {purchasedCount > 0 ? (
          <ConfirmDialog
            trigger={
              <Button
                className="w-full"
                style={{ height: 50, fontSize: 16, fontWeight: 600, background: "#C9F5CE", color: "#0E0C12" }}
                disabled={finalizando}
              >
                <Check size={17} strokeWidth={1.75} aria-hidden />
                {finalizando ? "Finalizando…" : `Finalizar compra (${purchasedCount} iten${purchasedCount !== 1 ? "s" : ""})`}
              </Button>
            }
            title="Finalizar compra"
            description={`Registra a compra de ${purchasedCount} iten${purchasedCount !== 1 ? "s" : ""} no histórico e os remove da lista ativa. Os itens ainda pendentes permanecem.`}
            confirmLabel="Finalizar"
            onConfirm={handleFinalize}
          />
        ) : (
          <Button
            variant="outline"
            className="w-full"
            style={{ height: 50, fontSize: 15, background: "transparent", color: "#fff", borderColor: "rgba(255,255,255,.2)" }}
            onClick={() => router.push("/compras")}
          >
            <ArrowLeft size={18} strokeWidth={1.75} aria-hidden />
            Voltar para lista
          </Button>
        )}
      </div>
    </div>
  );
}
