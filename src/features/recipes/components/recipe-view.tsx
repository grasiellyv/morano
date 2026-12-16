"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { ChefHat, Pencil, ShoppingCart, Star, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  addRecipeIngredientsToShoppingList,
  deleteRecipe,
  toggleFavoriteRecipe,
} from "@/features/recipes/actions";
import type { RecipeDetail, RecipeIngredient } from "@/features/recipes/queries";
import { RecipeForm } from "./recipe-form";
import { ConfirmDialog } from "@/components/feedback/confirm-dialog";
import { Button } from "@/components/ui/button";

function amount(i: RecipeIngredient) {
  if (i.quantity === null) return i.unit ?? "";
  return `${String(i.quantity).replace(".", ",")}${i.unit ? ` ${i.unit}` : ""}`;
}

const cardStyle = { background: "var(--card)", boxShadow: "var(--shadow)" };

function CookMode({ title, steps, onClose }: { title: string; steps: string[]; onClose: () => void }) {
  const [index, setIndex] = useState(0);
  const last = index === steps.length - 1;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Modo cozinhar: ${title}`}
      className="fixed inset-0 z-[80] flex flex-col p-6"
      style={{ background: "var(--background)" }}
    >
      <div className="flex items-center justify-between">
        <p className="text-[13px] font-semibold text-muted-foreground">
          Passo {index + 1} de {steps.length}
        </p>
        <Button type="button" variant="ghost" onClick={onClose}>Sair</Button>
      </div>
      <div className="flex flex-1 items-center overflow-y-auto">
        <p className="w-full text-[26px] leading-snug">{steps[index]}</p>
      </div>
      <div className="flex gap-2 pb-[env(safe-area-inset-bottom)]">
        <Button
          type="button"
          variant="outline"
          className="flex-1"
          style={{ height: 56 }}
          disabled={index === 0}
          onClick={() => setIndex(index - 1)}
        >
          Anterior
        </Button>
        <Button
          type="button"
          className="flex-1"
          style={{ height: 56 }}
          onClick={() => (last ? onClose() : setIndex(index + 1))}
        >
          {last ? "Terminei" : "Próximo"}
        </Button>
      </div>
    </div>
  );
}

export function RecipeView({ recipe }: { recipe: RecipeDetail }) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [cooking, setCooking] = useState(false);
  const [unchecked, setUnchecked] = useState<Set<string>>(new Set());
  const [pending, startTransition] = useTransition();

  if (editing) {
    return (
      <RecipeForm
        recipe={recipe}
        onDone={() => {
          setEditing(false);
          router.refresh();
        }}
        onCancel={() => setEditing(false)}
      />
    );
  }

  const selected = recipe.ingredients.filter((i) => !unchecked.has(i.id)).map((i) => i.id);

  const run = (fn: () => Promise<{ ok: boolean; message?: string }>) =>
    startTransition(async () => {
      try {
        const res = await fn();
        if (!res.ok) toast.error(res.message ?? "Não foi possível concluir.");
        else if (res.message) toast.success(res.message);
      } catch {
        toast.error("Sem conexão. Tente novamente.");
      }
    });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={pending}
          aria-pressed={recipe.favorite}
          onClick={() => run(() => toggleFavoriteRecipe(recipe.id, !recipe.favorite))}
          className="gap-1.5"
          style={{ height: 44 }}
        >
          <Star size={16} aria-hidden fill={recipe.favorite ? "currentColor" : "none"} />
          {recipe.favorite ? "Favorita" : "Favoritar"}
        </Button>
        <Button type="button" variant="outline" onClick={() => setEditing(true)} className="gap-1.5" style={{ height: 44 }}>
          <Pencil size={16} aria-hidden />
          Editar
        </Button>
        <ConfirmDialog
          trigger={
            <Button type="button" variant="outline" className="gap-1.5" style={{ height: 44 }}>
              <Trash2 size={16} aria-hidden />
              Excluir
            </Button>
          }
          title="Excluir receita"
          description={
            recipe.personal
              ? `Excluir "${recipe.title}"? Não dá para desfazer.`
              : `Excluir "${recipe.title}" para todo mundo da casa? Não dá para desfazer.`
          }
          confirmLabel="Excluir"
          destructive
          onConfirm={async () => {
            const res = await deleteRecipe(recipe.id);
            if (res.ok) router.push("/receitas");
            else toast.error(res.message);
          }}
        />
      </div>

      <section aria-labelledby="ingredientes" className="rounded-[16px] border border-border p-4" style={cardStyle}>
        <h2 id="ingredientes" className="mb-2 text-[15px] font-semibold">Ingredientes</h2>
        {recipe.ingredients.length === 0 ? (
          <p className="text-[13px] text-muted-foreground">Nenhum ingrediente anotado.</p>
        ) : (
          <>
            <ul>
              {recipe.ingredients.map((i) => (
                <li key={i.id}>
                  <label className="flex min-h-11 items-center gap-3 text-sm">
                    <input
                      type="checkbox"
                      className="size-5"
                      checked={!unchecked.has(i.id)}
                      onChange={() =>
                        setUnchecked((s) => {
                          const next = new Set(s);
                          if (!next.delete(i.id)) next.add(i.id);
                          return next;
                        })
                      }
                    />
                    <span className="min-w-0 flex-1">{i.name}</span>
                    <span className="text-muted-foreground">{amount(i)}</span>
                  </label>
                </li>
              ))}
            </ul>
            <Button
              type="button"
              variant="add"
              disabled={pending || selected.length === 0}
              onClick={() => run(() => addRecipeIngredientsToShoppingList(recipe.id, selected))}
              className="mt-3 w-full gap-2"
              style={{ height: 48 }}
            >
              <ShoppingCart size={17} aria-hidden />
              Adicionar à lista de compras
            </Button>
          </>
        )}
      </section>

      <section aria-labelledby="preparo" className="rounded-[16px] border border-border p-4" style={cardStyle}>
        <h2 id="preparo" className="mb-2 text-[15px] font-semibold">Modo de preparo</h2>
        {recipe.steps.length === 0 ? (
          <p className="text-[13px] text-muted-foreground">Nenhum passo anotado.</p>
        ) : (
          <>
            <ol className="list-decimal space-y-2 pl-5 text-sm">
              {recipe.steps.map((s, i) => (
                <li key={i}>{s}</li>
              ))}
            </ol>
            <Button type="button" onClick={() => setCooking(true)} className="mt-4 w-full gap-2" style={{ height: 48 }}>
              <ChefHat size={17} aria-hidden />
              Modo cozinhar
            </Button>
          </>
        )}
      </section>

      {cooking ? <CookMode title={recipe.title} steps={recipe.steps} onClose={() => setCooking(false)} /> : null}
    </div>
  );
}
