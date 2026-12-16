"use client";

import { useState, useTransition } from "react";
import { Plus, X } from "lucide-react";
import { createRecipe, updateRecipe } from "@/features/recipes/actions";
import { UNITS, type Unit } from "@/features/recipes/schemas";
import type { RecipeDetail } from "@/features/recipes/queries";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

type Row = { key: number; name: string; quantity: string; unit: Unit | "" };

const emptyRow = (key: number): Row => ({ key, name: "", quantity: "", unit: "" });

const fieldClass =
  "w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50";

/** Sem `recipe`, cria; com `recipe`, edita. */
export function RecipeForm({
  recipe,
  onDone,
  onCancel,
}: {
  recipe?: RecipeDetail;
  onDone: (id: string) => void;
  onCancel: () => void;
}) {
  const [title, setTitle] = useState(recipe?.title ?? "");
  const [personal, setPersonal] = useState(recipe?.personal ?? false);
  const [rows, setRows] = useState<Row[]>(() =>
    recipe?.ingredients.length
      ? recipe.ingredients.map((i, key) => ({
          key,
          name: i.name,
          quantity: i.quantity === null ? "" : String(i.quantity).replace(".", ","),
          unit: i.unit ?? "",
        }))
      : [emptyRow(0)],
  );
  const [steps, setSteps] = useState(recipe?.steps.join("\n") ?? "");
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  const patch = (key: number, change: Partial<Row>) =>
    setRows((rs) => rs.map((r) => (r.key === key ? { ...r, ...change } : r)));

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    const input = {
      title,
      personal,
      ingredients: rows
        .filter((r) => r.name.trim())
        .map((r) => ({
          name: r.name,
          quantity: r.quantity.trim() ? Number(r.quantity.replace(",", ".")) : null,
          unit: r.unit || null,
        })),
      steps: steps.split("\n").map((s) => s.trim()).filter(Boolean),
    };
    if (input.ingredients.some((i) => Number.isNaN(i.quantity))) {
      setError("A quantidade precisa ser um número, como 2 ou 1,5.");
      return;
    }
    startTransition(async () => {
      try {
        const res = recipe ? await updateRecipe(recipe.id, input) : await createRecipe(input);
        if (res.ok) onDone(res.id);
        else setError(res.message);
      } catch {
        setError("Sem conexão. Tente novamente.");
      }
    });
  }

  return (
    <form
      onSubmit={submit}
      className="space-y-4 rounded-[16px] border border-border p-4"
      style={{ background: "var(--card)", boxShadow: "var(--shadow)" }}
    >
      <h2 className="text-[15px] font-semibold">{recipe ? "Editar receita" : "Nova receita"}</h2>

      <label className="block">
        <span className="mb-2 block text-[12.5px] font-semibold">Nome da receita</span>
        <Input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          required
          maxLength={200}
          placeholder="Ex.: Bolo de fubá"
          disabled={pending}
          style={{ height: 44 }}
        />
      </label>

      {recipe ? null : (
        <fieldset>
          <legend className="mb-2 text-[12.5px] font-semibold">Quem vê</legend>
          <div className="flex flex-col gap-2 text-sm">
            <label className="flex min-h-11 items-center gap-2">
              <input type="radio" name="scope" checked={!personal} onChange={() => setPersonal(false)} />
              Todo mundo da casa
            </label>
            <label className="flex min-h-11 items-center gap-2">
              <input type="radio" name="scope" checked={personal} onChange={() => setPersonal(true)} />
              Só eu
            </label>
          </div>
        </fieldset>
      )}

      <fieldset className="space-y-2">
        <legend className="mb-2 text-[12.5px] font-semibold">Ingredientes</legend>
        {rows.map((r, i) => (
          <div key={r.key} className="grid grid-cols-[1fr_4.5rem_5.5rem_2.75rem] items-center gap-1.5">
            <Input
              value={r.name}
              onChange={(e) => patch(r.key, { name: e.target.value })}
              aria-label={`Ingrediente ${i + 1}`}
              placeholder="Ingrediente"
              maxLength={120}
              disabled={pending}
              style={{ height: 44 }}
            />
            <Input
              value={r.quantity}
              onChange={(e) => patch(r.key, { quantity: e.target.value })}
              aria-label={`Quantidade do ingrediente ${i + 1}`}
              placeholder="Qtd."
              inputMode="decimal"
              disabled={pending}
              style={{ height: 44 }}
            />
            <select
              value={r.unit}
              onChange={(e) => patch(r.key, { unit: e.target.value as Unit | "" })}
              aria-label={`Unidade do ingrediente ${i + 1}`}
              disabled={pending}
              className={`${fieldClass} h-11 px-1.5`}
            >
              <option value="">–</option>
              {UNITS.map((u) => (
                <option key={u} value={u}>{u}</option>
              ))}
            </select>
            <button
              type="button"
              aria-label={`Remover ingrediente ${i + 1}`}
              disabled={pending}
              onClick={() => setRows((rs) => (rs.length === 1 ? [emptyRow(r.key + 1)] : rs.filter((x) => x.key !== r.key)))}
              className="flex size-11 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary"
            >
              <X size={16} aria-hidden />
            </button>
          </div>
        ))}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={pending}
          onClick={() => setRows((rs) => [...rs, emptyRow(Math.max(...rs.map((r) => r.key)) + 1)])}
          className="gap-1.5"
        >
          <Plus size={16} aria-hidden />
          Mais um ingrediente
        </Button>
      </fieldset>

      <label className="block">
        <span className="mb-2 block text-[12.5px] font-semibold">Modo de preparo</span>
        <textarea
          value={steps}
          onChange={(e) => setSteps(e.target.value)}
          rows={6}
          disabled={pending}
          placeholder="Um passo por linha"
          className={`${fieldClass} py-2`}
        />
      </label>

      {error ? (
        <p role="alert" className="text-xs text-destructive">{error}</p>
      ) : null}

      <div className="flex gap-2">
        <Button type="submit" variant="add" disabled={pending} className="flex-1" style={{ height: 48 }}>
          {pending ? "Salvando…" : "Salvar receita"}
        </Button>
        <Button type="button" variant="ghost" disabled={pending} onClick={onCancel} style={{ height: 48 }}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}
