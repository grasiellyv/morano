import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth/require-user";
import { createClient } from "@/lib/supabase/server";

/**
 * Abre um anexo. O link do Storage é criado agora e vale 1 minuto, depois de a RLS confirmar que a
 * pessoa ainda mora na casa: um link guardado não continua abrindo depois que ela é removida.
 */
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  await requireUser();
  const { id } = await params;
  const notFound = () => new NextResponse("Arquivo não encontrado.", { status: 404 });
  if (!z.uuid().safeParse(id).success) return notFound();

  const supabase = await createClient();
  const { data: row } = await supabase.from("attachments").select("file_path").eq("id", id).maybeSingle();
  if (!row) return notFound();

  const { data } = await supabase.storage.from("home-files").createSignedUrl(row.file_path, 60);
  if (!data?.signedUrl) return notFound();

  return NextResponse.redirect(data.signedUrl, { status: 302, headers: { "Cache-Control": "no-store" } });
}
