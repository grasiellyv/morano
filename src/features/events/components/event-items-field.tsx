"use client";

import { useState } from "react";
import Link from "next/link";
import { CalendarDays, Plus, Sparkles, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/feedback/confirm-dialog";
import { initialFormState, type FormState } from "@/features/auth/form-state";
import { normalizeName } from "@/features/shopping/dedupe";
import { useProductSources } from "@/features/shopping/use-product-sources";
import { ProductAutocomplete } from "@/features/shopping/components/product-autocomplete";
import type { ProductSuggestion, ShoppingUnit, SuggestionSources } from "@/features/shopping/suggest";
import { MAX_EVENT_ITEMS, type EventItemInput, type LinkedEventItem } from "@/features/events/event-items";
import { suggestEventItems, type EventType } from "@/features/events/suggest-items";

const UNITS: ShoppingUnit[] = ["un", "kg", "g", "l", "ml", "pacote", "caixa"];

const MAX_QUANTITY = 9999;
const EMPTY_SOURCES: SuggestionSources = { categories: [], home: [] };

/** Soma ao item de mesmo nome (sem acento/caixa) e unidade, ou acrescenta um novo. */
function mergeItem(prev: EventItemInput[], draft: EventItemInput): EventItemInput[] {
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
  /** Itens que o evento já pôs na lista de compras (edição). */
  linked?: LinkedEventItem[];
  /** Erro de validação de `items` devolvido pela action ao salvar. */
  error?: string;
  /** Tira um item pendente vinculado do evento E da lista de compras (campo `id`). */
  removeAction?: (_: FormState, fd: FormData) => Promise<FormState>;
  /** false = sem permissão de Compras: o botão de remover fica desabilitado. */
  canRemove?: boolean;
  /** Tipo do evento: usado para calcular a sugestão de itens por nº de convidados. */
  eventType?: EventType;
};

/** "Itens / Compras necessárias": o que entra na lista de compras quando o evento for salvo. */
export function EventItemsField({
  sources: sourcesProp,
  linked = [],
  error,
  removeAction,
  canRemove = true,
  eventType = "outros",
}: Props) {
  const loadedSources = useProductSources(!sourcesProp);
  const sources = sourcesProp ?? loadedSources ?? EMPTY_SOURCES;
  const [items, setItems] = useState<EventItemInput[]>([]);
  const [name, setName] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [unit, setUnit] = useState<ShoppingUnit>("un");
  const [categoryId, setCategoryId] = useState<string | null>(null);
  const [guestCount, setGuestCount] = useState("");

  const [quantityError, setQuantityError] = useState<string | null>(null);
  const [removedIds, setRemovedIds] = useState<string[]>([]);
  const [removeError, setRemoveError] = useState<string | null>(null);

  const full = items.length >= MAX_EVENT_ITEMS;
  const visibleLinked = linked.filter((l) => !removedIds.includes(l.id));
  const hasRemovable = !!removeAction && visibleLinked.some((l) => !l.is_purchased);

  const guestCountNum = Number(guestCount);
  const suggestions = suggestEventItems(guestCountNum, eventType);

  function addSuggestions() {
    if (suggestions.length === 0 || full) return;
    const remaining = MAX_EVENT_ITEMS - items.length;
    const toAdd = suggestions.slice(0, remaining);
    setItems((prev) =>
      toAdd.reduce(
        (acc, s) => mergeItem(acc, { name: s.name, quantity: s.quantity, unit: s.unit, category_id: null }),
        prev,
      ),
    );
  }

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
  const draft: EventItemInput = { name: name.trim(), quantity: draftQty, unit, category_id: categoryId };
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
    <section className="flat ev-items" aria-labelledby="event-items-title">
      <h3 id="event-items-title" className="ev-items-title">Itens / Compras necessárias</h3>
      <p className="ev-items-hint">Entram na lista de compras quando você salvar o evento.</p>

      <input type="hidden" name="items" value={JSON.stringify(effective)} />

      <div className="ev-guest-suggest">
        <label htmlFor="event-guest-count" className="field-label">
          Nº de convidados <span className="tiny">(opcional, calcula sugestão de itens)</span>
        </label>
        <div className="ev-guest-suggest-row">
          <Input
            id="event-guest-count"
            type="number"
            min="0"
            step="1"
            value={guestCount}
            onChange={(e) => setGuestCount(e.target.value)}
            placeholder="Ex.: 10"
            aria-label="Número de convidados"
            className="ev-guest-qty"
          />
          <Button
            type="button"
            variant="add"
            size="sm"
            onClick={addSuggestions}
            disabled={suggestions.length === 0 || full}
            className="gap-1.5"
          >
            <Sparkles size={15} strokeWidth={1.75} aria-hidden />
            Adicionar sugestões{suggestions.length > 0 ? ` (${suggestions.length})` : ""}
          </Button>
        </div>
        {guestCountNum > 0 && suggestions.length === 0 ? (
          <p className="tiny">Sem sugestão de itens para este tipo de evento.</p>
        ) : null}
      </div>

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
                    description={`“${l.name}” sai deste evento e da lista de compras.`}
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

      {full ? <p className="ev-items-note">No máximo {MAX_EVENT_ITEMS} itens por evento.</p> : null}
      {quantityError || error ? (
        <p role="alert" className="field-error ev-items-err">{quantityError ?? error}</p>
      ) : null}

      {/* Enter adiciona o item (em vez de enviar o formulário do evento). */}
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
              "aria-label": "Produto do evento",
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
