import { z } from "zod";

export const SPECIES = ["cachorro", "gato", "passaro", "peixe", "roedor", "outro"] as const;
export type Species = (typeof SPECIES)[number];

export const SPECIES_LABELS: Record<Species, string> = {
  cachorro: "Cachorro",
  gato: "Gato",
  passaro: "Pássaro",
  peixe: "Peixe",
  roedor: "Roedor",
  outro: "Outro",
};

export const addPetSchema = z.object({
  name: z
    .string()
    .trim()
    .min(1, { error: "Dê um nome ao animal" })
    .max(60, { error: "Nome deve ter no máximo 60 caracteres" }),
  species: z.enum(SPECIES, { error: "Escolha a espécie" }),
  notes: z.string().trim().max(500, { error: "Máximo de 500 caracteres" }).optional(),
});

export const deletePetSchema = z.object({ id: z.string().uuid() });

export const CARE_KINDS = ["remedio", "outro"] as const;
export type CareItemKind = (typeof CARE_KINDS)[number];

export const CARE_KIND_LABELS: Record<CareItemKind, string> = {
  remedio: "Remédio",
  outro: "Outro",
};

export const addCareItemSchema = z.object({
  pet_id: z.string().uuid(),
  kind: z.enum(CARE_KINDS, { error: "Escolha o tipo" }),
  name: z
    .string()
    .trim()
    .min(1, { error: "Dê um nome ao cuidado" })
    .max(120, { error: "Nome deve ter no máximo 120 caracteres" }),
  dose: z.string().trim().max(120, { error: "Máximo de 120 caracteres" }).optional(),
  schedule: z.string().trim().max(120, { error: "Máximo de 120 caracteres" }).optional(),
});

export const editCareItemSchema = addCareItemSchema.omit({ pet_id: true }).extend({
  id: z.string().uuid(),
});

export const removeCareItemSchema = z.object({ id: z.string().uuid() });

export const restockCareItemSchema = z.object({ id: z.string().uuid() });
