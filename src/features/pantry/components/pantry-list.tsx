"use client";

import { useState, useTransition } from "react";
import { Minus, Plus, ShoppingCart, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  addPantryItem,
  deletePantryItem,
  restockPantryItem,
  updatePantryItemQuantity,
  type ActionResult,
} from "@/features/pantry/actions";
import type { PantryItem, PantryState } from "@/features/pantry/queries";
import { UNITS, type Unit } from "@/features/recipes/schemas";
import { ConfirmDialog } from "@/components/feedback/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const GROUPS: { state: PantryState; title: string }[] = [
  { state: "critical", title: "Acabou" },
  { state: "low", title: "Acabando" },
  { state: "ok", title: "Em dia" },
];

const cardStyle = { background: "var(--card)", boxShadow: "var(--shadow)" };
const format = (n: number) => String(n).replace(".", ",");
const parse = (s: string) => Number(s.trim().replace(",", ".") || "0");

const iconButton =
  "flex size-11 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary disabled:opacity-40";

function ItemRow({ item }: { item: PantryItem }) {
  const [pending, startTransition] = useTransition();
  const run = (fn: () => Promise<ActionResult>) =>
    startTransition(async () => {
      try {
        const res = await fn();
        if (!res.ok) toast.error(res.message);
        else if (res.message) toast.success(res.message);
      } catch {
        toast.error("Sem conexão. Tente novamente.");
      }
    });
  const set = (q: number) =>
    run(() => updatePantryItemQuantity(item.id, Math.min(9999, Math.max(0, Math.round(q * 100) / 100))));

  return (
    <li className="space-y-1 px-3.5 py-2.5">
      <div className="flex items-center gap-1">
        <div className="min-w-0 flex-1">
          <p className="truncate text-[14px] font-semibold">{item.name}</p>
          <p className="text-[12px] text-muted-foreground">
            {format(item.quantity)} {item.unit} · avisar em {format(item.lowThreshold)}
          </p>
        </div>
        <button type="button" className={iconButton} disabled={pending || item.quantity <= 0} aria-label={`Diminuir ${item.name}`} onClick={() => set(item.quantity - 1)}>
          <Minus size={17} aria-hidden />
        </button>
        <button type="button" className={iconButton} disabled={pending} aria-label={`Aumentar ${item.name}`} onClick={() => set(item.quantity + 1)}>
          <Plus size={17} aria-hidden />
        </button>
        <ConfirmDialog
          trigger={
            <button type="button" className={iconButton} disabled={pending} aria-label={`Remover ${item.name}`}>
              <Trash2 size={16} aria-hidden />
            </button>
          }
          title="Remover do estoque"
          description={`Remover "${item.name}" do estoque? Não dá para desfazer.`}
          confirmLabel="Remover"
          destructive
          onConfirm={() => run(() => deletePantryItem(item.id))}
        />
      </div>
      {item.state !== "ok" ? (
        <Button type="button" variant="add" size="sm" disabled={pending} className="gap-1.5" onClick={() => run(() => restockPantryItem(item.id))}>
          <ShoppingCart size={15} aria-hidden />
          Comprar agora
        </Button>
      ) : null}
    </li>
  );
}

function AddForm() {
  const [name, setName] = useState("");
  const [quantity, setQuantity] = useState("");
  const [unit, setUnit] = useState<Unit>("un");
  const [threshold, setThreshold] = useState("1");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const q = parse(quantity);
    const t = parse(threshold);
    if (Number.isNaN(q) || Number.isNaN(t)) {
      setError("Use números, como 2 ou 1,5.");
      return;
    }
    startTransition(async () => {
      try {
        const res = await addPantryItem({ name, quantity: q, unit, lowThreshold: t });
        if (res.ok) {
          setName("");
          setQuantity("");
        } else setError(res.message);
      } catch {
        setError("Sem conexão. Tente novamente.");
      }
    });
  }

  return (
    <form onSubmit={submit} className="space-y-3 rounded-[16px] border border-border p-4" style={cardStyle}>
      <p className="text-[15px] font-semibold">Novo item no estoque</p>
      <label className="block">
        <span className="mb-2 block text-[12.5px] font-semibold">Nome</span>
        <Input value={name} onChange={(e) => setName(e.target.value)} required maxLength={200} placeholder="Ex.: Arroz" disabled={pending} style={{ height: 44 }} />
      </label>
      <div className="grid grid-cols-3 gap-2">
        <label className="block">
          <span className="mb-2 block text-[12.5px] font-semibold">Tenho</span>
          <Input value={quantity} onChange={(e) => setQuantity(e.target.value)} inputMode="decimal" placeholder="0" disabled={pending} style={{ height: 44 }} />
        </label>
        <label className="block">
          <span className="mb-2 block text-[12.5px] font-semibold">Unidade</span>
          <select value={unit} onChange={(e) => setUnit(e.target.value as Unit)} disabled={pending} className="h-11 w-full rounded-lg border border-input bg-background px-2 text-sm">
            {UNITS.map((u) => (
              <option key={u} value={u}>{u}</option>
            ))}
          </select>
        </label>
        <label className="block">
          <span className="mb-2 block text-[12.5px] font-semibold">Avisar em</span>
          <Input value={threshold} onChange={(e) => setThreshold(e.target.value)} inputMode="decimal" disabled={pending} style={{ height: 44 }} />
        </label>
      </div>
      {error ? <p role="alert" className="text-xs text-destructive">{error}</p> : null}
      <Button type="submit" variant="add" disabled={pending} className="w-full gap-2 text-[15px] font-semibold" style={{ height: 48 }}>
        <Plus size={18} aria-hidden />
        {pending ? "Adicionando…" : "Adicionar ao estoque"}
      </Button>
    </form>
  );
}

export function PantryList({ items }: { items: PantryItem[] }) {
  return (
    <div className="space-y-4">
      {items.length === 0 ? (
        <p className="rounded-[16px] border border-dashed border-border px-4 py-8 text-center text-[13px] text-muted-foreground" style={{ background: "var(--card)" }}>
          Anote o que a casa tem. Quando algo estiver acabando, dá para mandar para Compras em um toque.
        </p>
      ) : (
        GROUPS.map(({ state, title }) => {
          const group = items.filter((i) => i.state === state);
          if (!group.length) return null;
          return (
            <section key={state}>
              <h2 className="mb-2 text-[15px] font-semibold">{title}</h2>
              <ul className="divide-y divide-border overflow-hidden rounded-[16px] border border-border" style={cardStyle}>
                {group.map((item) => (
                  <ItemRow key={item.id} item={item} />
                ))}
              </ul>
            </section>
          );
        })
      )}
      <AddForm />
    </div>
  );
}
