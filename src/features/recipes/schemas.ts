import { z } from "zod";

export const UNITS = ["un", "kg", "g", "l", "ml", "pacote", "caixa"] as const;
export type Unit = (typeof UNITS)[number];

export const recipeSchema = z.object({
  title: z.string().trim().min(1, "Dê um nome à receita.").max(200, "Nome muito longo."),
  personal: z.boolean(),
  ingredients: z
    .array(
      z.object({
        name: z.string().trim().min(1, "Ingrediente sem nome.").max(120, "Ingrediente com nome muito longo."),
        quantity: z
          .number()
          .positive("A quantidade precisa ser maior que zero.")
          .max(9999, "Quantidade muito alta.")
          .nullable()
          .default(null),
        unit: z.enum(UNITS).nullable().default(null),
      }),
    )
    .max(100, "Muitos ingredientes."),
  steps: z
    .array(z.string().trim().min(1).max(1000, "Passo muito longo (máximo de 1000 caracteres)."))
    .max(100, "Muitos passos."),
});

export type RecipeInput = z.input<typeof recipeSchema>;
