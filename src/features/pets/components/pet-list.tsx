"use client";

import { useActionState, useRef, useState, useTransition } from "react";
import { Package, Pencil, Pill, Plus, ShoppingCart, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { addCareItem, deletePet, editCareItem, removeCareItem, restockCareItem } from "@/features/pets/actions";
import { initialFormState, type FormState } from "@/features/auth/form-state";
import { CARE_KINDS, CARE_KIND_LABELS, SPECIES_LABELS, type CareItemKind } from "@/features/pets/schemas";
import { SpeciesIcon } from "@/features/pets/species-icon";
import type { Pet } from "@/features/pets/queries";
import type { CareItem } from "@/features/pets/care-items";
import { ConfirmDialog } from "@/components/feedback/confirm-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

function chipClass(selected: boolean) {
  return [
    "inline-flex h-8 items-center gap-1.5 rounded-[10px] border px-2.5 text-[12.5px] font-medium transition-colors",
    "outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50",
    selected
      ? "border-transparent bg-[var(--nav-active)] text-[var(--nav-active-ink)]"
      : "border-border bg-card text-foreground hover:bg-secondary",
  ].join(" ");
}

function CareKindIcon({ kind, size = 15 }: { kind: CareItemKind; size?: number }) {
  return kind === "remedio" ? <Pill size={size} aria-hidden /> : <Package size={size} aria-hidden />;
}

/** Formulário de cuidado: sem `item`, cria; com `item`, edita. */
function CareItemForm({
  petId,
  item,
  onCancel,
}: {
  petId: string;
  item?: CareItem;
  onCancel: () => void;
}) {
  const formRef = useRef<HTMLFormElement>(null);
  const [kind, setKind] = useState<CareItemKind>(item?.kind ?? "remedio");
  const action = item ? editCareItem : addCareItem;

  const [state, dispatch, pending] = useActionState(
    async (prev: FormState, fd: FormData): Promise<FormState> => {
      const result = await action(prev, fd);
      if (result.status === "success") {
        if (item) onCancel();
        else {
          formRef.current?.reset();
          setKind("remedio");
        }
      }
      return result;
    },
    initialFormState,
  );

  return (
    <form
      ref={formRef}
      action={dispatch}
      className="space-y-2 rounded-[12px] border border-dashed border-border p-2.5"
    >
      {item ? <input type="hidden" name="id" value={item.id} /> : <input type="hidden" name="pet_id" value={petId} />}
      <input type="hidden" name="kind" value={kind} />

      <div role="radiogroup" aria-label="Tipo de cuidado" className="flex gap-1.5">
        {CARE_KINDS.map((k) => (
          <button
            key={k}
            type="button"
            role="radio"
            aria-checked={kind === k}
            onClick={() => setKind(k)}
            disabled={pending}
            className={chipClass(kind === k)}
          >
            <CareKindIcon kind={k} size={14} />
            {CARE_KIND_LABELS[k]}
          </button>
        ))}
      </div>

      <div>
        <Input
          name="name"
          required
          maxLength={120}
          placeholder="Ex.: Antipulgas"
          defaultValue={item?.name}
          disabled={pending}
          aria-invalid={!!state.fieldErrors?.name}
          style={{ height: 40 }}
        />
        {state.fieldErrors?.name ? (
          <span className="mt-1 block text-xs text-destructive">{state.fieldErrors.name}</span>
        ) : null}
      </div>

      <div className="grid grid-cols-2 gap-2">
        <Input
          name="dose"
          maxLength={120}
          placeholder="Dose (opcional)"
          defaultValue={item?.dose ?? ""}
          disabled={pending}
          style={{ height: 40 }}
        />
        <Input
          name="schedule"
          maxLength={120}
          placeholder="Frequência (opcional)"
          defaultValue={item?.schedule ?? ""}
          disabled={pending}
          style={{ height: 40 }}
        />
      </div>

      {state.status === "error" && state.message ? (
        <p role="alert" className="text-xs text-destructive">{state.message}</p>
      ) : null}

      <div className="flex gap-2">
        <Button type="submit" variant="add" size="xs" disabled={pending} className="gap-1.5">
          <Plus size={14} aria-hidden />
          {pending ? "Salvando…" : item ? "Salvar" : "Adicionar cuidado"}
        </Button>
        <Button type="button" variant="ghost" size="xs" disabled={pending} onClick={onCancel}>
          Cancelar
        </Button>
      </div>
    </form>
  );
}

function CareItemRow({ item }: { item: CareItem }) {
  const [editing, setEditing] = useState(false);
  const [removing, startRemove] = useTransition();
  const [restocking, startRestock] = useTransition();

  if (editing) {
    return (
      <li className="py-2">
        <CareItemForm petId={item.pet_id} item={item} onCancel={() => setEditing(false)} />
      </li>
    );
  }

  return (
    <li className="flex items-start gap-2 py-2" style={{ opacity: removing ? 0.5 : 1 }}>
      <span className="mt-0.5 shrink-0" style={{ color: "var(--muted-foreground)" }}>
        <CareKindIcon kind={item.kind} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-medium">{item.name}</p>
        {item.dose || item.schedule ? (
          <p className="truncate text-[12px]" style={{ color: "var(--muted-foreground)" }}>
            {[item.dose, item.schedule].filter(Boolean).join(" · ")}
          </p>
        ) : null}
      </div>
      <div className="flex shrink-0 items-center gap-1">
        <Button
          type="button"
          variant="add"
          size="xs"
          disabled={restocking}
          className="gap-1 whitespace-nowrap"
          onClick={() =>
            startRestock(async () => {
              const fd = new FormData();
              fd.set("id", item.id);
              const res = await restockCareItem(initialFormState, fd);
              if (res.status === "error") toast.error(res.message ?? "Não foi possível adicionar à lista.");
              else if (res.message) toast.success(res.message);
            })
          }
        >
          <ShoppingCart size={14} aria-hidden />
          Comprar agora
        </Button>
        <button
          type="button"
          aria-label={`Editar ${item.name}`}
          onClick={() => setEditing(true)}
          className="flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-secondary"
        >
          <Pencil size={15} aria-hidden />
        </button>
        <ConfirmDialog
          trigger={
            <button
              type="button"
              disabled={removing}
              aria-label={`Remover ${item.name}`}
              className="flex size-8 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
            >
              <Trash2 size={15} aria-hidden />
            </button>
          }
          title="Remover cuidado"
          description={`Remover "${item.name}" da lista de cuidados?`}
          confirmLabel="Remover"
          destructive
          onConfirm={() =>
            startRemove(async () => {
              const fd = new FormData();
              fd.set("id", item.id);
              const res = await removeCareItem(initialFormState, fd);
              if (res.status === "error") toast.error(res.message ?? "Não foi possível remover.");
            })
          }
        />
      </div>
    </li>
  );
}

function PetRow({ pet, careItems, last }: { pet: Pet; careItems: CareItem[]; last: boolean }) {
  const [pending, startTransition] = useTransition();
  const [addingCare, setAddingCare] = useState(false);

  return (
    <li
      className="flex items-start gap-3 px-3.5 py-3"
      style={{ borderBottom: last ? undefined : "1px solid var(--border)", opacity: pending ? 0.5 : 1 }}
    >
      <span
        className="flex size-10 shrink-0 items-center justify-center rounded-[12px]"
        style={{ background: "#F6DDB9", color: "#6E420F" }}
      >
        <SpeciesIcon species={pet.species} size={20} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-[14px] font-semibold">{pet.name}</p>
        <p className="text-[12px]" style={{ color: "var(--muted-foreground)" }}>
          {SPECIES_LABELS[pet.species]}
        </p>
        {pet.notes ? <p className="mt-1 whitespace-pre-line text-[13px]">{pet.notes}</p> : null}

        <div className="mt-2.5" style={{ borderTop: "1px solid var(--border)", paddingTop: 8 }}>
          <div className="flex items-center justify-between gap-2">
            <p className="text-[12px] font-semibold" style={{ color: "var(--muted-foreground)" }}>
              Remédios e estoque
            </p>
            {!addingCare ? (
              <button
                type="button"
                onClick={() => setAddingCare(true)}
                className="inline-flex items-center gap-1 text-[12px] font-semibold"
                style={{ color: "var(--magenta)" }}
              >
                <Plus size={13} aria-hidden />
                Adicionar
              </button>
            ) : null}
          </div>

          {careItems.length > 0 ? (
            <ul>
              {careItems.map((item) => (
                <CareItemRow key={item.id} item={item} />
              ))}
            </ul>
          ) : !addingCare ? (
            <p className="mt-1 text-[12px]" style={{ color: "var(--muted-foreground)" }}>
              Nenhum remédio ou item de estoque cadastrado.
            </p>
          ) : null}

          {addingCare ? (
            <div className="mt-2">
              <CareItemForm petId={pet.id} onCancel={() => setAddingCare(false)} />
            </div>
          ) : null}
        </div>
      </div>
      <ConfirmDialog
        trigger={
          <button
            type="button"
            disabled={pending}
            aria-label={`Remover ${pet.name}`}
            className="flex size-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
          >
            <Trash2 size={17} aria-hidden />
          </button>
        }
        title="Remover animal"
        description={`Remover ${pet.name} da casa?`}
        confirmLabel="Remover"
        destructive
        onConfirm={() =>
          startTransition(async () => {
            const fd = new FormData();
            fd.set("id", pet.id);
            const res = await deletePet(initialFormState, fd);
            if (res.status === "error") toast.error(res.message ?? "Não foi possível remover.");
          })
        }
      />
    </li>
  );
}

export function PetList({
  pets,
  careItemsByPet,
}: {
  pets: Pet[];
  careItemsByPet: Record<string, CareItem[]>;
}) {
  if (pets.length === 0) return null;
  return (
    <ul
      className="overflow-hidden rounded-[16px] border border-border"
      style={{ background: "var(--card)", boxShadow: "var(--shadow)" }}
    >
      {pets.map((p, i) => (
        <PetRow key={p.id} pet={p} careItems={careItemsByPet[p.id] ?? []} last={i === pets.length - 1} />
      ))}
    </ul>
  );
}
