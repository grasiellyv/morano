"use client";

import { useState } from "react";
import Link from "next/link";
import { CalendarDays, Plus, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { ConfirmDialog } from "@/components/feedback/confirm-dialog";
import { initialFormState, type FormState } from "@/features/auth/form-state";
import { normalizeName } from "@/features/shopping/dedupe";
import { useProductSources } from "@/features/shopping/use-product-sources";
import { ProductAutocomplete } from "@/features/shopping/components/product-autocomplete";
import type { ProductSuggestion, ShoppingUnit, SuggestionSources } from "@/features/shopping/suggest";
import {
  MAX_MAINTENANCE_ITEMS,
  type MaintenanceItemInput,
  type LinkedMaintenanceItem,
} from "@/features/manutencao/maintenance-items";

const UNITS: ShoppingUnit[] = ["un", "kg", "g", "l", "ml", "pacote", "caixa"];

const MAX_QUANTITY = 9999;
const EMPTY_SOURCES: SuggestionSources = { categories: [], home: [] };

/** Soma ao item de mesmo nome (sem acento/caixa) e unidade, ou acrescenta um novo. */
function mergeItem(prev: MaintenanceItemInput[], draft: MaintenanceItemInput): MaintenanceItemInput[] {
  const key = normalizeName(draft.name);
  const idx = prev.findIndex((i) => normalizeName(i.name) === key && i.unit === draft.unit);
  if (idx < 0) return [...prev, draft];
  const next = [...prev];
  const cur = next[idx]!;
  next[idx] = { ...cur, quantity: Math.min(Math.round((cur.quantity + draft.quantity) * 100) / 100, MAX_QUANTITY) };
  return next;
}

type Props = {
  /** Fontes do autocomplete. Sem elas, são buscadas sob demanda (e em cache) quando o campo aparece. */
  sources?: SuggestionSources;
  /** Itens que a ocorrência já pôs na lista de compras (edição). */
  linked?: LinkedMaintenanceItem[];
  /** Erro de validação de `items` devolvido pela action ao salvar. */
  error?: string;
  /** Tira um item pendente vinculado da ocorrência E da lista de compras (campo `id`). */
  removeAction?: (_: FormState, fd: FormData) => Promise<FormState>;
  /** false = sem permissão de Compras: o botão de remover fica desabilitado. */
  canRemove?: boolean;
};

/** "Itens / Compras necessárias": o que entra na lista de compras quando a ocorrência for registrada. */
export function MaintenanceItemsField({ sources: sourcesProp, linked = [], error, removeAction, canRemove = true }: Props) {
  const loadedSources = useProductSources(!sourcesProp);
  const sources = sourcesProp ?? loadedSources ?? EMPTY_SOURCES;
  const [items, setItems] = useState<MaintenanceItemInput[]>([]);
  const [name, setName] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [unit, setUnit] = useState<ShoppingUnit>("un");
  const [categoryId, setCategoryId] = useState<string | null>(null);

  const [quantityError, setQuantityError] = useState<string | null>(null);
  const [removedIds, setRemovedIds] = useState<string[]>([]);
  const [removeError, setRemoveError] = useState<string | null>(null);

  const full = items.length >= MAX_MAINTENANCE_ITEMS;
  const visibleLinked = linked.filter((l) => !removedIds.includes(l.id));
  const hasRemovable = !!removeAction && visibleLinked.some((l) => !l.is_purchased);

  async function removeLinked(id: string) {
    if (!removeAction) return;
    setRemoveError(null);
    const fd = new FormData();
    fd.set("id", id);
    const result = await removeAction(initialFormState, fd);
    if (result.status === "error") setRemoveError(result.message ?? "Não foi possível remover o item.");
    else setRemovedIds((prev) => [...prev, id]);
  }

  const draftQty = Number(quantity);
  const draftValid = name.trim().length > 0 && Number.isFinite(draftQty) && draftQty > 0 && draftQty <= MAX_QUANTITY;
  const draft: MaintenanceItemInput = { name: name.trim(), quantity: draftQty, unit, category_id: categoryId };
  // O que o formulário envia: os itens adicionados + o que está digitado e ainda não foi "adicionado".
  const effective = draftValid && !full ? mergeItem(items, draft) : items;

  function addDraft() {
    if (!name.trim() || full) return;
    if (!Number.isFinite(draftQty) || draftQty <= 0) return;
    if (draftQty > MAX_QUANTITY) {
      setQuantityError(`Quantidade máxima: ${MAX_QUANTITY}.`);
      return;
    }
    setQuantityError(null);
    setItems((prev) => mergeItem(prev, draft));
    setName("");
    setQuantity("1");
    setUnit("un");
    setCategoryId(null);
  }

  function selectSuggestion(s: ProductSuggestion) {
    setName(s.name);
    setCategoryId(s.categoryId);
    if (s.unit) setUnit(s.unit);
  }

  return (
    <section className="flat ev-items" aria-labelledby="maintenance-items-title">
      <h3 id="maintenance-items-title" className="ev-items-title">Itens / Compras necessárias</h3>
      <p className="ev-items-hint">Entram na lista de compras quando você registrar a ocorrência.</p>

      <input type="hidden" name="items" value={JSON.stringify(effective)} />

      {visibleLinked.length > 0 ? (
        <div className="ev-linked-block">
          <p className="ev-items-subtitle">Já na lista</p>
          <ul className="ev-linked">
            {visibleLinked.map((l) => (
              <li key={l.id} className="ev-linked-row">
                <CalendarDays size={13} strokeWidth={1.75} aria-hidden className="ev-linked-icon" />
                <span className="ev-linked-text">
                  {l.name} · {l.quantity} {l.unit}
                </span>
                {l.is_purchased ? <span className="ev-linked-done">Comprado</span> : null}
                {!l.is_purchased && removeAction ? (
                  <ConfirmDialog
                    trigger={
                      <button
                        type="button"
                        disabled={!canRemove}
                        aria-label={`Remover ${l.name} da lista de compras`}
                        className="ev-rm"
                      >
                        <X size={14} strokeWidth={1.75} aria-hidden />
                      </button>
                    }
                    title="Remover da lista de compras?"
                    description={`“${l.name}” sai desta ocorrência e da lista de compras.`}
                    confirmLabel="Remover"
                    destructive
                    onConfirm={() => removeLinked(l.id)}
                  />
                ) : null}
              </li>
            ))}
          </ul>
          {hasRemovable && !canRemove ? (
            <p className="ev-items-note">Sem permissão para Compras.</p>
          ) : null}
          {removeError ? (
            <p role="alert" className="field-error ev-items-err">{removeError}</p>
          ) : null}
          <Link href="/compras" className="link ev-linked-link">
            Ver na lista de compras
          </Link>
        </div>
      ) : null}

      {items.length > 0 ? (
        <ul className="ev-items-list">
          {items.map((i) => (
            <li
              key={`${normalizeName(i.name)}|${i.unit}`}
              className="ev-item"
            >
              <span className="ev-item-text">{`${i.name} · ${i.quantity} ${i.unit}`}</span>
              <button
                type="button"
                aria-label={`Remover ${i.name}`}
                onClick={() => setItems((prev) => prev.filter((p) => p !== i))}
                className="ev-rm"
              >
                <X size={14} strokeWidth={1.75} aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      ) : null}

      {full ? <p className="ev-items-note">No máximo {MAX_MAINTENANCE_ITEMS} itens por ocorrência.</p> : null}
      {quantityError || error ? (
        <p role="alert" className="field-error ev-items-err">{quantityError ?? error}</p>
      ) : null}

      {/* Enter adiciona o item (em vez de enviar o formulário da ocorrência). */}
      <div
        className="ev-add"
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.defaultPrevented && e.target instanceof HTMLInputElement) {
            e.preventDefault();
            addDraft();
          }
        }}
      >
        <div className="ev-add-product">
          <ProductAutocomplete
            name="item-rascunho"
            value={name}
            onValueChange={(v) => {
              setName(v);
              setCategoryId(null);
            }}
            onSelect={selectSuggestion}
            sources={sources}
            placeholder="Ex.: leite de amêndoas"
            inputProps={{
              "aria-label": "Produto da manutenção",
              disabled: full,
              maxLength: 120,
            }}
          />
        </div>
        <Input
          type="number"
          min="0.01"
          max={MAX_QUANTITY}
          step="any"
          value={quantity}
          onChange={(e) => {
            setQuantity(e.target.value);
            setQuantityError(null);
          }}
          disabled={full}
          aria-label="Quantidade do item"
          className="ev-add-qty"
        />
        <select
          value={unit}
          onChange={(e) => setUnit(e.target.value as ShoppingUnit)}
          disabled={full}
          className="field-input ev-add-unit"
          aria-label="Unidade do item"
        >
          {UNITS.map((u) => (
            <option key={u} value={u}>{u}</option>
          ))}
        </select>
        <button
          type="button"
          onClick={addDraft}
          disabled={full}
          aria-label="Adicionar item"
          className="btn btn-line ev-add-btn"
        >
          <Plus size={16} strokeWidth={1.75} aria-hidden />
          Adicionar
        </button>
      </div>
    </section>
  );
}
