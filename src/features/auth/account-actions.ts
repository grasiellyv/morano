"use server";

import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { collectHomeIds, removeFilesOfDeletedHomes } from "./account-files";
import { requireUser } from "@/lib/auth/require-user";
import { type FormState, textField } from "@/features/auth/form-state";

/** Apaga a conta de quem está logado. O que acontece com cada casa é decidido no banco, numa transação. */
export async function deleteAccount(_: FormState, fd: FormData): Promise<FormState> {
  const { id: userId } = await requireUser();

  if (textField(fd, "confirm").trim().toUpperCase() !== "EXCLUIR") {
    return { status: "error", fieldErrors: { confirm: "Digite EXCLUIR para confirmar." } };
  }

  const supabase = await createClient();
  // Lido antes: depois do RPC a pessoa já não é membro de casa nenhuma.
  const homeIds = await collectHomeIds(userId);
  const { error } = await supabase.rpc("delete_my_account");
  if (error) {
    console.error("[conta:excluir]", error);
    return { status: "error", message: "Não foi possível excluir a conta. Nada foi apagado. Tente de novo." };
  }

  await removeFilesOfDeletedHomes(homeIds);

  // O usuário já não existe: a chamada ao servidor de auth pode falhar, o que importa é limpar os cookies.
  await supabase.auth.signOut({ scope: "local" }).catch(() => undefined);
  redirect("/");
}
