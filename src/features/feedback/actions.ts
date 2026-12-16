"use server";

import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { requireUser } from "@/lib/auth/require-user";
import { type FormState, textField } from "@/features/auth/form-state";

const messageSchema = z
  .string()
  .trim()
  .min(1, "Escreva a sua mensagem.")
  .max(2000, "A mensagem pode ter até 2000 caracteres.");

export async function submitFeedback(_: FormState, fd: FormData): Promise<FormState> {
  const { id: userId } = await requireUser();
  const parsed = messageSchema.safeParse(textField(fd, "message"));
  if (!parsed.success) return { status: "error", message: parsed.error.issues[0]?.message };

  const supabase = await createClient();
  const { data: profile } = await supabase
    .from("profiles")
    .select("current_home_id")
    .eq("id", userId)
    .maybeSingle();

  const { data, error } = await supabase
    .from("feedback_submissions")
    .insert({ home_id: profile?.current_home_id ?? null, message: parsed.data })
    .select("ticket_number")
    .single();
  if (error || !data) return { status: "error", message: "Não foi possível enviar. Tente novamente." };

  return { status: "success", message: `Ticket #${data.ticket_number} registrado. Obrigada por colaborar!` };
}
