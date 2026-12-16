"use client";

import { ShoppingBag, BellRing, ChefHat, Home as HomeIcon, type LucideIcon } from "lucide-react";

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
  return (
    <section aria-label="Exemplos para o assistente" data-tour="categories" className="mb-2">
      <p className="text-muted-foreground mb-1.5 px-1 text-[12.5px] font-medium">Exemplos para o assistente</p>
      <div className="grid grid-cols-2 gap-2">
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
                  onClick={() => onPickExample(example)}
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
