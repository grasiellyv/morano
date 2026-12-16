"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChefHat, ChevronRight, Plus, Star } from "lucide-react";
import type { RecipeSummary } from "@/features/recipes/queries";
import { RecipeForm } from "./recipe-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const fold = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

export function RecipeBook({ recipes }: { recipes: RecipeSummary[] }) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [onlyFavorites, setOnlyFavorites] = useState(false);
  const [creating, setCreating] = useState(false);

  if (creating) {
    return <RecipeForm onDone={(id) => router.push(`/receitas/${id}`)} onCancel={() => setCreating(false)} />;
  }

  const q = fold(query.trim());
  const visible = recipes.filter((r) => (!onlyFavorites || r.favorite) && (!q || fold(r.title).includes(q)));

  return (
    <div className="space-y-4">
      {recipes.length > 0 ? (
        <div className="flex gap-2">
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Buscar receita"
            placeholder="Buscar receita"
            style={{ height: 44 }}
          />
          <Button
            type="button"
            variant={onlyFavorites ? "default" : "outline"}
            aria-pressed={onlyFavorites}
            onClick={() => setOnlyFavorites((v) => !v)}
            className="gap-1.5"
            style={{ height: 44 }}
          >
            <Star size={16} aria-hidden />
            Favoritas
          </Button>
        </div>
      ) : null}

      {recipes.length === 0 ? (
        <div
          className="flex flex-col items-center gap-2 rounded-[16px] border border-dashed border-border px-4 py-8 text-center"
          style={{ background: "var(--card)" }}
        >
          <ChefHat size={28} aria-hidden className="text-muted-foreground" />
          <p className="text-[15px] font-semibold">Nenhuma receita ainda</p>
          <p className="text-[13px] text-muted-foreground">
            Guarde o que dá certo na cozinha e mande os ingredientes para Compras.
          </p>
        </div>
      ) : visible.length === 0 ? (
        <p className="py-4 text-center text-[13px] text-muted-foreground">Nenhuma receita encontrada.</p>
      ) : (
        <ul
          className="overflow-hidden rounded-[16px] border border-border"
          style={{ background: "var(--card)", boxShadow: "var(--shadow)" }}
        >
          {visible.map((r, i) => (
            <li key={r.id} style={{ borderTop: i ? "1px solid var(--border)" : undefined }}>
              <Link
                href={`/receitas/${r.id}`}
                className="flex min-h-14 items-center gap-3 px-3.5 py-2 text-foreground no-underline"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-semibold">{r.title}</span>
                  {r.personal ? <span className="block text-[12px] text-muted-foreground">Só eu</span> : null}
                </span>
                {r.favorite ? <Star size={16} aria-label="Favorita" fill="currentColor" style={{ color: "var(--gold)" }} /> : null}
                <ChevronRight size={18} aria-hidden className="text-muted-foreground" />
              </Link>
            </li>
          ))}
        </ul>
      )}

      <Button
        type="button"
        variant="add"
        onClick={() => setCreating(true)}
        className="w-full gap-2 text-[15px] font-semibold"
        style={{ height: 48 }}
      >
        <Plus size={18} aria-hidden />
        Nova receita
      </Button>
    </div>
  );
}
