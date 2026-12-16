"use client";

import { useActionState, useState } from "react";
import { initialFormState } from "@/features/auth/form-state";
import { saveAppliance } from "../actions";
import type { Appliance } from "../queries";
import { CATEGORIES, CATEGORY_LABELS } from "../schemas";

const field =
  "border-input bg-card focus-visible:ring-ring h-12 w-full rounded-[12px] border px-3 text-[15px] outline-none focus-visible:ring-2 disabled:opacity-60";
const label = "mb-1.5 block text-[13px] font-semibold";
const group = "text-muted-foreground mb-3 text-[11.5px] font-semibold uppercase tracking-[0.08em]";

export function ApplianceForm({ appliance, rooms }: { appliance?: Appliance; rooms: Array<{ id: string; name: string }> }) {
  const [state, dispatch, pending] = useActionState(saveAppliance, initialFormState);
  // Campos controlados: depois de um erro o React reseta o <form>, e a pessoa não pode perder o que digitou.
  const [values, setValues] = useState({
    name: appliance?.name ?? "",
    category: appliance?.category ?? "geladeira",
    room_id: appliance?.room_id ?? "",
    brand: appliance?.brand ?? "",
    model: appliance?.model ?? "",
    serial_number: appliance?.serial_number ?? "",
    purchase_date: appliance?.purchase_date ?? "",
    warranty_until: appliance?.warranty_until ?? "",
    notes: appliance?.notes ?? "",
  });
  const bind = (name: keyof typeof values) => ({
    name,
    value: values[name],
    disabled: pending,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) =>
      setValues((v) => ({ ...v, [name]: e.target.value })),
    "aria-invalid": state.fieldErrors?.[name] ? true : undefined,
  });
  const err = (name: string) =>
    state.fieldErrors?.[name] ? (
      <p role="alert" className="mt-1 text-[13px] text-[#912018]">
        {state.fieldErrors[name]}
      </p>
    ) : null;

  return (
    <form action={dispatch} className="space-y-8">
      {appliance ? <input type="hidden" name="id" value={appliance.id} /> : null}

      <fieldset className="space-y-4">
        <legend className={group}>O equipamento</legend>
        <div>
          <label className={label} htmlFor="ap-name">Nome</label>
          <input id="ap-name" className={field} placeholder="Ex.: Geladeira da cozinha" required maxLength={120} {...bind("name")} />
          {err("name")}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={label} htmlFor="ap-category">Tipo</label>
            <select id="ap-category" className={field} {...bind("category")}>
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>{CATEGORY_LABELS[c]}</option>
              ))}
            </select>
          </div>
          <div>
            <label className={label} htmlFor="ap-room">Cômodo</label>
            <select id="ap-room" className={field} {...bind("room_id")}>
              <option value="">Nenhum</option>
              {rooms.map((r) => (
                <option key={r.id} value={r.id}>{r.name}</option>
              ))}
            </select>
          </div>
        </div>
      </fieldset>

      <fieldset className="space-y-4">
        <legend className={group}>Compra e garantia</legend>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={label} htmlFor="ap-purchase">Comprado em</label>
            <input id="ap-purchase" type="date" className={field} {...bind("purchase_date")} />
            {err("purchase_date")}
          </div>
          <div>
            <label className={label} htmlFor="ap-warranty">Garantia até</label>
            <input id="ap-warranty" type="date" className={field} {...bind("warranty_until")} />
            {err("warranty_until")}
          </div>
        </div>
      </fieldset>

      <fieldset className="space-y-4">
        <legend className={group}>Detalhes (opcional)</legend>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className={label} htmlFor="ap-brand">Marca</label>
            <input id="ap-brand" className={field} maxLength={80} {...bind("brand")} />
          </div>
          <div>
            <label className={label} htmlFor="ap-model">Modelo</label>
            <input id="ap-model" className={field} maxLength={80} {...bind("model")} />
          </div>
        </div>
        <div>
          <label className={label} htmlFor="ap-serial">Número de série</label>
          <input id="ap-serial" className={field} maxLength={80} {...bind("serial_number")} />
        </div>
        <div>
          <label className={label} htmlFor="ap-notes">Observações</label>
          <textarea id="ap-notes" className={`${field} min-h-24 py-2.5`} maxLength={2000} placeholder="Ex.: 220 V, trocar o filtro a cada 6 meses" {...bind("notes")} />
        </div>
      </fieldset>

      {state.status === "error" && state.message ? (
        <p role="alert" className="rounded-[12px] border border-[#FDA29B] bg-[#FEF3F2] p-3 text-[13px] text-[#912018]">
          {state.message}
        </p>
      ) : null}

      <button
        type="submit"
        disabled={pending}
        className="bg-add text-add-foreground hover:bg-add-hover focus-visible:ring-ring flex min-h-12 w-full items-center justify-center rounded-[12px] text-[15px] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:bg-[#E9E5E3] disabled:text-[#4A4550]"
      >
        {pending ? "Salvando…" : appliance ? "Salvar alterações" : "Cadastrar equipamento"}
      </button>
    </form>
  );
}
