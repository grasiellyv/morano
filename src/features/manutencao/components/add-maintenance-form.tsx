"use client";

import { useActionState, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { createMaintenanceItem } from "@/features/manutencao/actions";
import { initialFormState, type FormState } from "@/features/auth/form-state";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Plus } from "lucide-react";
import { MAINTENANCE_PRIORITY_LABEL, MAINTENANCE_TYPE_LABEL } from "@/features/manutencao/labels";
import { MaintenanceItemsField } from "@/features/manutencao/components/maintenance-items-field";

const selectClass =
  "h-9 w-full rounded-lg border border-input bg-background px-2 py-1 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50";

const textareaClass =
  "min-h-[72px] w-full rounded-lg border border-input bg-background px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50 resize-none";

const PRIORITIES = ["baixa", "media", "alta"] as const;
type Priority = (typeof PRIORITIES)[number];

type Props = {
  rooms: Array<{ id: string; name: string }>;
  members: Array<{ user_id: string; full_name: string | null }>;
  appliances?: Array<{ id: string; name: string }>;
  /** Vindo da ficha de um equipamento: já abre as opções com ele escolhido. */
  initialApplianceId?: string | null;
};

export function AddMaintenanceForm({ rooms, members, appliances = [], initialApplianceId = null }: Props) {
  const formRef = useRef<HTMLFormElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);
  const [titleValue, setTitleValue] = useState("");
  const [showExtras, setShowExtras] = useState(!!initialApplianceId);
  const [applianceId, setApplianceId] = useState(initialApplianceId ?? "");
  const [showItems, setShowItems] = useState(false);
  const [priority, setPriority] = useState<Priority>("media");

  const wrappedCreate = async (prev: FormState, fd: FormData): Promise<FormState> => {
    const result = await createMaintenanceItem(prev, fd);
    if (result.status === "success") {
      setTitleValue("");
      setShowExtras(false);
      setShowItems(false);
      setPriority("media");
      setApplianceId("");
      toast.success("Item adicionado.");
    }
    return result;
  };

  const [state, dispatch, pending] = useActionState(wrappedCreate, initialFormState);

  useEffect(() => {
    if (state.status === "success") {
      formRef.current?.reset();
      titleRef.current?.focus();
    }
  }, [state]);

  return (
    <form ref={formRef} action={dispatch} className="space-y-3">
      <div className="flex gap-2">
        <Input
          ref={titleRef}
          name="title"
          value={titleValue}
          onChange={(e) => setTitleValue(e.target.value)}
          placeholder="Descrever o problema ou serviço…"
          autoComplete="off"
          required
          disabled={pending}
          aria-label="Título"
          aria-invalid={!!state.fieldErrors?.title}
          className="flex-1"
        />
        <Button type="submit" variant="add" disabled={pending}>
          <Plus aria-hidden strokeWidth={1.75} />
          {pending ? "Adicionando…" : "Adicionar"}
        </Button>
      </div>

      {state.fieldErrors?.title ? (
        <p className="text-xs text-destructive">{state.fieldErrors.title}</p>
      ) : null}

      <button
        type="button"
        onClick={() => setShowExtras((v) => !v)}
        className="text-xs text-muted-foreground underline-offset-4 hover:underline"
      >
        {showExtras ? "Menos opções" : "Mais opções (descrição, cômodo, prioridade, tipo, responsável)"}
      </button>

      {showExtras ? (
        <div className="space-y-3 pt-1">
          <div>
            <label className="mb-1 block text-xs text-muted-foreground">Descrição</label>
            <textarea
              name="description"
              disabled={pending}
              className={textareaClass}
              placeholder="Detalhes adicionais…"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-muted-foreground">Cômodo</label>
            <select name="room_id" disabled={pending} className={selectClass}>
              <option value="">Nenhum</option>
              {rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name}
                </option>
              ))}
            </select>
          </div>
          {appliances.length > 0 ? (
            <div>
              <label className="mb-1 block text-xs text-muted-foreground" htmlFor="maintenance-appliance">
                Equipamento
              </label>
              <select
                id="maintenance-appliance"
                name="appliance_id"
                value={applianceId}
                onChange={(e) => setApplianceId(e.target.value)}
                disabled={pending}
                className={selectClass}
              >
                <option value="">Nenhum</option>
                {appliances.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
              </select>
            </div>
          ) : null}
          <div>
            <input type="hidden" name="priority" value={priority} />
            <p id="maintenance-priority-label" className="mb-1 block text-xs text-muted-foreground">
              Prioridade
            </p>
            <div
              role="group"
              aria-labelledby="maintenance-priority-label"
              className="flex gap-1.5 rounded-lg border border-input bg-background p-1"
            >
              {PRIORITIES.map((p) => (
                <button
                  key={p}
                  type="button"
                  disabled={pending}
                  aria-pressed={priority === p}
                  onClick={() => setPriority(p)}
                  className={`flex-1 rounded-md px-2 py-1.5 text-sm transition-colors disabled:opacity-50 ${
                    priority === p
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground hover:bg-secondary"
                  }`}
                >
                  {MAINTENANCE_PRIORITY_LABEL[p]}
                </button>
              ))}
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs text-muted-foreground">Tipo</label>
            <select name="type" defaultValue="outros" disabled={pending} className={selectClass}>
              {Object.entries(MAINTENANCE_TYPE_LABEL).map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block text-xs text-muted-foreground">Responsável</label>
            <select name="assigned_to" defaultValue="" disabled={pending} className={selectClass}>
              <option value="">Ninguém definido</option>
              {members.map((m) => (
                <option key={m.user_id} value={m.user_id}>
                  {m.full_name ?? "Sem nome"}
                </option>
              ))}
            </select>
          </div>
          <div>
            <button
              type="button"
              onClick={() => setShowItems((v) => !v)}
              className="text-xs text-muted-foreground underline-offset-4 hover:underline"
            >
              {showItems ? "Ocultar peças" : "Precisa comprar alguma peça?"}
            </button>
            {showItems ? (
              <div className="pt-2">
                <MaintenanceItemsField error={state.fieldErrors?.items} />
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {state.status === "error" && state.message ? (
        <p className="text-xs text-destructive">{state.message}</p>
      ) : null}
    </form>
  );
}
