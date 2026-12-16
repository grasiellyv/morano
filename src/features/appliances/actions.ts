"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { PLAN_LIMIT_ERRORS } from "@/constants/plans";
import { type FormState, fieldErrorsFrom, textField } from "@/features/auth/form-state";
import { requireUser } from "@/lib/auth/require-user";
import { createClient } from "@/lib/supabase/server";
import { applianceSchema, attachmentSchema, storageFileName } from "./schemas";

const BUCKET = "home-files";
const NO_HOME = "Casa não encontrada. Tente novamente.";

async function context() {
  const { id: userId } = await requireUser();
  const supabase = await createClient();
  const { data: profile } = await supabase.from("profiles").select("current_home_id").eq("id", userId).maybeSingle();
  return { supabase, homeId: profile?.current_home_id ?? null };
}

function parseForm(fd: FormData) {
  return applianceSchema.safeParse({
    name: textField(fd, "name"),
    category: textField(fd, "category"),
    room_id: textField(fd, "room_id"),
    brand: textField(fd, "brand"),
    model: textField(fd, "model"),
    serial_number: textField(fd, "serial_number"),
    purchase_date: textField(fd, "purchase_date"),
    warranty_until: textField(fd, "warranty_until"),
    notes: textField(fd, "notes"),
  });
}

/** Cria (sem `id`) ou edita (com `id`) um equipamento e leva para a ficha dele. */
export async function saveAppliance(_: FormState, fd: FormData): Promise<FormState> {
  const { supabase, homeId } = await context();
  if (!homeId) return { status: "error", message: NO_HOME };

  const parsed = parseForm(fd);
  if (!parsed.success) return { status: "error", fieldErrors: fieldErrorsFrom(parsed.error) };

  const id = textField(fd, "id");
  let savedId: string;
  if (id) {
    if (!z.uuid().safeParse(id).success) return { status: "error", message: "Equipamento inválido." };
    const { data, error } = await supabase.from("appliances").update(parsed.data).eq("id", id).eq("home_id", homeId).select("id");
    if (error || !data?.length) return { status: "error", message: "Não foi possível salvar. Tente novamente." };
    savedId = id;
  } else {
    const { data, error } = await supabase.from("appliances").insert({ home_id: homeId, ...parsed.data }).select("id").single();
    if (error) {
      return {
        status: "error",
        message: error.message === "plan_limit_appliances" ? PLAN_LIMIT_ERRORS.plan_limit_appliances : "Não foi possível salvar. Tente novamente.",
      };
    }
    savedId = data.id;
  }

  revalidatePath("/casa/equipamentos");
  revalidatePath("/inicio");
  redirect(`/casa/equipamentos/${savedId}`);
}

export async function deleteAppliance(_: FormState, fd: FormData): Promise<FormState> {
  const { supabase, homeId } = await context();
  if (!homeId) return { status: "error", message: NO_HOME };
  const id = z.uuid().safeParse(textField(fd, "id"));
  if (!id.success) return { status: "error", message: "Equipamento inválido." };

  // Os caminhos são lidos antes: as linhas de anexo somem em cascata com o equipamento.
  const { data: files, error: filesError } = await supabase.from("attachments").select("file_path").eq("home_id", homeId).eq("appliance_id", id.data);
  if (filesError) return { status: "error", message: "Não foi possível excluir. Tente novamente." };

  // O equipamento sai primeiro: se o banco negar (não é de quem pediu), nenhum arquivo é tocado.
  const { data, error } = await supabase.from("appliances").delete().eq("id", id.data).eq("home_id", homeId).select("id");
  if (error) return { status: "error", message: "Não foi possível excluir. Tente novamente." };
  if (!data?.length) return { status: "error", message: "Só quem cadastrou, o dono ou um admin da casa pode excluir este equipamento." };

  if (files?.length) {
    const { error: storageError } = await supabase.storage.from(BUCKET).remove(files.map((f) => f.file_path));
    if (storageError) console.error("[equipamentos:apagar-arquivos]", storageError);
  }

  revalidatePath("/casa/equipamentos");
  revalidatePath("/manutencao");
  revalidatePath("/inicio");
  redirect("/casa/equipamentos");
}

export type StartUploadResult = { ok: true; id: string; path: string } | { ok: false; message: string };

/**
 * Primeiro passo do envio de um anexo: registra o arquivo (o banco confere casa, plano e caminho)
 * e devolve onde o navegador deve gravar. O conteúdo vai direto do navegador para o Storage.
 */
export async function startUpload(input: { applianceId: string; fileName: string; mimeType: string; size: number }): Promise<StartUploadResult> {
  const { supabase, homeId } = await context();
  if (!homeId) return { ok: false, message: NO_HOME };

  const parsed = attachmentSchema.safeParse(input);
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0]?.message ?? "Arquivo inválido." };

  const id = randomUUID();
  const path = `${homeId}/${id}/${storageFileName(parsed.data.fileName)}`;
  const { error } = await supabase.from("attachments").insert({
    id,
    home_id: homeId,
    appliance_id: parsed.data.applianceId,
    kind: parsed.data.mimeType === "application/pdf" ? "document" : "photo",
    file_path: path,
    file_name: parsed.data.fileName,
    mime_type: parsed.data.mimeType,
    size_bytes: parsed.data.size,
  });
  if (error) {
    return { ok: false, message: error.message === "plan_limit_attachments" ? PLAN_LIMIT_ERRORS.plan_limit_attachments : "Não foi possível enviar o arquivo." };
  }
  return { ok: true, id, path };
}

/** Apaga um anexo (arquivo e registro). Também desfaz um envio que falhou no meio. */
export async function deleteAttachment(attachmentId: string, applianceId: string): Promise<{ ok: boolean; message?: string }> {
  const { supabase, homeId } = await context();
  if (!homeId) return { ok: false, message: NO_HOME };
  if (!z.uuid().safeParse(attachmentId).success) return { ok: false, message: "Arquivo inválido." };

  const { data: row } = await supabase.from("attachments").select("file_path").eq("id", attachmentId).eq("home_id", homeId).maybeSingle();
  if (!row) return { ok: false, message: "Arquivo não encontrado." };

  // O registro sai primeiro: se o banco negar, o arquivo não é tocado.
  const { data: deleted, error } = await supabase.from("attachments").delete().eq("id", attachmentId).eq("home_id", homeId).select("id");
  if (error) return { ok: false, message: "Não foi possível apagar o arquivo." };
  if (!deleted?.length) return { ok: false, message: "Só quem enviou, o dono ou um admin da casa pode apagar este arquivo." };

  const { error: storageError } = await supabase.storage.from(BUCKET).remove([row.file_path]);
  if (storageError) console.error("[equipamentos:apagar-arquivo]", storageError);

  revalidatePath(`/casa/equipamentos/${applianceId}`);
  return { ok: true };
}
