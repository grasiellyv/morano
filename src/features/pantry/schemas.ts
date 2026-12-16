import { z } from "zod";
import { UNITS } from "@/features/recipes/schemas";

const amount = z
  .number({ message: "Informe um número." })
  .min(0, "A quantidade não pode ser negativa.")
  .max(9999, "Quantidade muito alta.");

export const pantryItemSchema = z.object({
  name: z.string().trim().min(1, "Dê um nome ao item.").max(200, "Nome muito longo."),
  quantity: amount,
  unit: z.enum(UNITS),
  lowThreshold: amount,
});

export const quantitySchema = amount;

export type PantryItemInput = z.input<typeof pantryItemSchema>;
