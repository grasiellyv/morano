"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { Check, ChevronDown, House, Plus } from "lucide-react";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { initialFormState } from "@/features/auth/form-state";
import { switchCurrentHome } from "@/features/homes/actions";
import type { UserHome } from "@/features/homes/queries";

const ROLE_LABEL: Record<UserHome["role"], string> = {
  owner: "Sua casa",
  admin: "Você administra",
  member: "Você mora aqui",
};

/**
 * Nome da casa no cabeçalho do Início. Abre a lista das casas da pessoa, para trocar de casa ou
 * criar outra. A troca recarrega o app inteiro de propósito: caches do cliente (autocomplete de
 * produtos, por exemplo) são da casa anterior.
 */
export function HomeSwitcher({ homes, homeName }: { homes: UserHome[]; homeName: string }) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function choose(home: UserHome) {
    if (home.isCurrent) {
      setOpen(false);
      return;
    }
    setError(null);
    startTransition(async () => {
      try {
        const fd = new FormData();
        fd.set("homeId", home.id);
        const state = await switchCurrentHome(initialFormState, fd);
        if (state.status === "success") window.location.assign("/inicio");
        else setError(state.message ?? "Não foi possível trocar de casa.");
      } catch {
        setError("Sem conexão. Tente de novo.");
      }
    });
  }

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (!next) setError(null);
      }}
    >
      <SheetTrigger
        className="tiny focus-visible:ring-ring mx-auto -my-2 flex min-h-11 max-w-full items-center justify-center gap-1 rounded-full px-3 outline-none focus-visible:ring-2"
        aria-label={`Casa atual: ${homeName}. Trocar de casa`}
      >
        <span className="truncate">{homeName}</span>
        <ChevronDown aria-hidden size={14} strokeWidth={1.75} className="shrink-0" />
      </SheetTrigger>
      <SheetContent aria-describedby={undefined}>
        <SheetTitle className="h2 mb-3">{homes.length > 1 ? "Trocar de casa" : "Sua casa"}</SheetTitle>
        <ul className="flex flex-col gap-2">
          {homes.map((home) => (
            <li key={home.id}>
              <button
                type="button"
                disabled={pending}
                aria-current={home.isCurrent ? "true" : undefined}
                onClick={() => choose(home)}
                className="border-border bg-card focus-visible:ring-ring flex min-h-16 w-full items-center gap-3 rounded-full border px-3 text-left outline-none focus-visible:ring-2 disabled:opacity-50 aria-[current]:bg-secondary"
              >
                <span aria-hidden className="bg-secondary flex size-10 shrink-0 items-center justify-center rounded-full">
                  <House size={18} strokeWidth={1.75} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[14px] font-semibold">{home.name}</span>
                  <span className="text-muted-foreground block text-[12px]">{ROLE_LABEL[home.role]}</span>
                </span>
                {home.isCurrent ? <Check aria-hidden size={18} strokeWidth={1.75} className="mr-2 shrink-0" /> : null}
              </button>
            </li>
          ))}
        </ul>
        <Link
          href="/casa/nova"
          onClick={() => setOpen(false)}
          className="border-border focus-visible:ring-ring mt-2 flex min-h-14 w-full items-center justify-center gap-2 rounded-full border border-dashed text-[14px] font-semibold outline-none focus-visible:ring-2"
        >
          <Plus aria-hidden size={18} strokeWidth={1.75} />
          Criar outra casa
        </Link>
        {error ? (
          <p role="alert" className="text-destructive mt-3 text-[13px]">
            {error}
          </p>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
