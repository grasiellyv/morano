import { z } from "zod";

export const CATEGORIES = [
  "geladeira",
  "maquina_lavar",
  "ar_condicionado",
  "micro_ondas",
  "fogao",
  "televisao",
  "lava_loucas",
  "outro",
] as const;
export type ApplianceCategory = (typeof CATEGORIES)[number];

export const CATEGORY_LABELS: Record<ApplianceCategory, string> = {
  geladeira: "Geladeira",
  maquina_lavar: "Máquina de lavar",
  ar_condicionado: "Ar-condicionado",
  micro_ondas: "Micro-ondas",
  fogao: "Fogão",
  televisao: "Televisão",
  lava_loucas: "Lava-louças",
  outro: "Outro",
};

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, { error: `Máximo de ${max} caracteres` })
    .transform((v) => v || null);
const optionalDate = z
  .string()
  .regex(/^(\d{4}-\d{2}-\d{2})?$/, { error: "Data inválida" })
  .transform((v) => v || null);

export const applianceSchema = z.object({
  name: z.string().trim().min(1, { error: "Dê um nome ao equipamento" }).max(120, { error: "Máximo de 120 caracteres" }),
  category: z.enum(CATEGORIES, { error: "Escolha o tipo" }),
  room_id: z.union([z.literal(""), z.uuid({ error: "Cômodo inválido" })]).transform((v) => v || null),
  brand: optionalText(80),
  model: optionalText(80),
  serial_number: optionalText(80),
  purchase_date: optionalDate,
  warranty_until: optionalDate,
  notes: optionalText(2000),
});

export const MIME_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "application/pdf"] as const;
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

export const attachmentSchema = z.object({
  applianceId: z.uuid(),
  fileName: z.string().trim().min(1).max(255),
  mimeType: z.enum(MIME_TYPES, { error: "Envie uma foto (JPG, PNG, WebP, HEIC) ou um PDF." }),
  size: z.number().int().positive().max(MAX_FILE_BYTES, { error: "O arquivo pode ter até 10 MB." }),
});

/** Nome seguro para o caminho no Storage: sem acentos, espaços ou separadores. */
export function storageFileName(name: string): string {
  const clean = name
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .replace(/[^a-zA-Z0-9._-]+/g, "-")
    .replace(/\.{2,}/g, ".")
    .replace(/-{2,}/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "");
  return clean.slice(-120) || "arquivo";
}
