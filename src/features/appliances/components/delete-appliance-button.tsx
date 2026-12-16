"use client";

import { Trash2 } from "lucide-react";
import { ConfirmDialog } from "@/components/feedback/confirm-dialog";
import { initialFormState } from "@/features/auth/form-state";
import { deleteAppliance } from "../actions";

export function DeleteApplianceButton({ id, name }: { id: string; name: string }) {
  async function confirm() {
    const fd = new FormData();
    fd.set("id", id);
    // Em caso de sucesso a action redireciona e não retorna.
    const state = await deleteAppliance(initialFormState, fd);
    if (state?.status === "error") throw new Error(state.message);
  }

  return (
    <ConfirmDialog
      trigger={
        <button type="button" className="focus-visible:ring-ring mt-8 flex min-h-11 w-full items-center justify-center gap-2 rounded-[12px] text-[13.5px] font-medium text-[#B42318] outline-none hover:bg-[#FEF3F2] focus-visible:ring-2">
          <Trash2 size={17} strokeWidth={1.75} aria-hidden />
          Excluir equipamento
        </button>
      }
      title="Excluir equipamento"
      description={`Excluir “${name}”? As fotos e os documentos dele são apagados. As manutenções continuam no histórico.`}
      confirmLabel="Excluir"
      destructive
      onConfirm={confirm}
    />
  );
}
