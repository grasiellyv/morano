import { useId, useState, type CSSProperties } from "react";
import type { ShoppingCategory } from "@/features/shopping/queries-categories";
import { MISSIONS, MISSION_LABELS, type Mission } from "@/features/shopping/schemas";
import { MISSION_TONE, MISSION_DOT } from "@/features/shopping/mission-ui";
import { Pill } from "@/components/ui/pill";

const selectClass =
  "h-9 w-full rounded-lg border border-input bg-background px-2 py-1 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50";

// Cor da missão vai por custom property: o CSS (.pill .dt) lê --dot, com fallback
// para currentColor nos outros usos de Pill que não setam --dot (mesmo padrão de add-item-form.tsx).
const dotVar = (m: Mission) => ({ "--dot": MISSION_DOT[m] }) as CSSProperties;

/**
 * Missão/ocasião e categoria padrão de uma lista inteligente. Os dois campos são
 * `mission` e `category_id` do formulário ("" = sem vínculo). Diferente do
 * formulário de item, aqui missão continua opcional — por isso o grupo inclui
 * uma pill "Nenhuma".
 */
export function ListLinkFields({
  categories,
  defaultMission,
  defaultCategoryId,
  disabled,
}: {
  categories: ShoppingCategory[];
  defaultMission: string | null;
  defaultCategoryId: string | null;
  disabled: boolean;
}) {
  const [mission, setMission] = useState<Mission | "">(
    (defaultMission as Mission | null) ?? "",
  );
  const groupId = useId();

  return (
    <div className="grid w-full grid-cols-1 gap-3 sm:grid-cols-2">
      <div role="radiogroup" aria-labelledby={`${groupId}-mission`}>
        <p id={`${groupId}-mission`} className="mb-1 text-xs font-medium text-muted-foreground">
          Missão ou ocasião
        </p>
        <input type="hidden" name="mission" value={mission} />
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            role="radio"
            aria-checked={mission === ""}
            onClick={() => setMission("")}
            disabled={disabled}
            className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
          >
            <Pill line={mission !== ""} style={{ height: 30 }}>
              Nenhuma
            </Pill>
          </button>
          {MISSIONS.map((m) => {
            const active = mission === m;
            return (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => setMission(m)}
                disabled={disabled}
                className="rounded-full outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
              >
                <Pill
                  tone={active ? MISSION_TONE[m] : undefined}
                  line={!active}
                  style={{ height: 30, ...(active ? dotVar(m) : {}) }}
                >
                  {active ? <i className="dt" style={{ opacity: 1 }} aria-hidden /> : null}
                  {MISSION_LABELS[m]}
                </Pill>
              </button>
            );
          })}
        </div>
      </div>
      <label className="block text-xs font-medium text-muted-foreground">
        Categoria padrão
        <select
          name="category_id"
          defaultValue={defaultCategoryId ?? ""}
          disabled={disabled}
          aria-label="Categoria padrão"
          className={selectClass + " mt-1"}
        >
          <option value="">Nenhuma</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
