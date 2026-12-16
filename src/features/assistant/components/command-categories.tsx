"use client";

import { useId, useState } from "react";
import { ShoppingBag, BellRing, ChefHat, ChevronDown, Home as HomeIcon, type LucideIcon } from "lucide-react";

type Category = { key: string; label: string; Icon: LucideIcon; examples: string[] };

/**
 * "Lembrar" e "Cozinhar" ainda não têm ação própria (Onda 3: reminders/recipes). Clicar num
 * exemplo delas hoje preenche o campo e, ao enviar, cai em "não entendi" — o mesmo
 * comportamento que o assistente já tem para qualquer frase fora do escopo atual.
 */
const CATEGORIES: Category[] = [
  {
    key: "comprar",
    label: "Comprar",
    Icon: ShoppingBag,
    examples: ["Comprei a beterraba", "Preciso de detergente"],
  },
  {
    key: "lembrar",
    label: "Lembrar",
    Icon: BellRing,
    examples: ["Me lembra de pagar o condomínio amanhã"],
  },
  {
    key: "cozinhar",
    label: "Cozinhar",
    Icon: ChefHat,
    examples: ["Qual receita combina com o que tenho na geladeira?"],
  },
  {
    key: "casa",
    label: "Casa",
    Icon: HomeIcon,
    examples: ["Troquei o filtro do ar-condicionado", "Quantas pendências a casa tem?"],
  },
];

/**
 * Grid de 4 categorias com exemplos clicáveis que só PREENCHEM o campo do `QuickCommand`
 * (`onPickExample`) — quem envia é a pessoa, no botão de enviar.
 */
export function CommandCategories({ onPickExample }: { onPickExample: (text: string) => void }) {
  const [open, setOpen] = useState(false);
  const panelId = useId();

  function pick(example: string) {
    onPickExample(example);
    setOpen(false);
  }

  return (
    <section aria-label="Exemplos para o assistente">
      <button
        type="button"
        data-tour="categories"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
        className="text-muted-foreground focus-visible:ring-ring mx-auto flex min-h-11 items-center gap-1 rounded-full px-4 text-[12.5px] font-semibold outline-none focus-visible:ring-2"
      >
        {open ? "ocultar exemplos" : "ver exemplos"}
        <ChevronDown aria-hidden size={15} strokeWidth={1.75} className={open ? "rotate-180" : undefined} />
      </button>
      <div id={panelId} hidden={!open} className="mt-1 grid grid-cols-2 gap-2">
        {CATEGORIES.map((cat) => (
          <div key={cat.key} className="bg-card border-border rounded-[14px] border p-2.5">
            <div className="text-foreground mb-1.5 flex items-center gap-1.5 text-[12.5px] font-semibold">
              <cat.Icon aria-hidden size={15} strokeWidth={1.75} className="text-muted-foreground" />
              {cat.label}
            </div>
            <div className="flex flex-col gap-1">
              {cat.examples.map((example) => (
                <button
                  key={example}
                  type="button"
                  onClick={() => pick(example)}
                  className="bg-secondary text-foreground hover:bg-muted focus-visible:ring-ring rounded-[8px] px-2 py-1.5 text-left text-[12px] leading-snug outline-none focus-visible:ring-2"
                >
                  {example}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
