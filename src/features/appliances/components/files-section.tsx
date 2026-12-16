"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { FileText, Image as ImageIcon, Lock, Paperclip, Trash2 } from "lucide-react";
import { ConfirmDialog } from "@/components/feedback/confirm-dialog";
import { createClient } from "@/lib/supabase/client";
import { deleteAttachment, startUpload } from "../actions";
import type { ApplianceFile } from "../queries";
import { PhotoMetadataError, stripPhotoMetadata } from "../photo";
import { MAX_FILE_BYTES, MIME_TYPES } from "../schemas";

export function FilesSection({
  applianceId,
  files,
  allowed,
  userId,
  manager,
}: {
  applianceId: string;
  files: ApplianceFile[];
  allowed: boolean;
  userId: string;
  manager: boolean;
}) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function upload(picked: File) {
    setError(null);
    if (!(MIME_TYPES as readonly string[]).includes(picked.type)) return setError("Envie uma foto (JPG, PNG, WebP, HEIC) ou um PDF.");
    setBusy(true);
    try {
      let file: File;
      try {
        file = await stripPhotoMetadata(picked);
      } catch (e) {
        if (e instanceof PhotoMetadataError) return setError(e.message);
        throw e;
      }
      if (file.size > MAX_FILE_BYTES) return setError("O arquivo pode ter até 10 MB.");
      const start = await startUpload({ applianceId, fileName: file.name, mimeType: file.type, size: file.size });
      if (!start.ok) return setError(start.message);
      const { error: uploadError } = await createClient().storage.from("home-files").upload(start.path, file, { contentType: file.type });
      if (uploadError) {
        await deleteAttachment(start.id, applianceId);
        return setError("Não foi possível enviar o arquivo. Tente de novo.");
      }
      router.refresh();
    } catch {
      setError("Sem conexão. Tente de novo.");
    } finally {
      setBusy(false);
      if (input.current) input.current.value = "";
    }
  }

  async function remove(id: string) {
    const result = await deleteAttachment(id, applianceId);
    if (!result.ok) throw new Error(result.message);
    router.refresh();
  }

  return (
    <section aria-labelledby="arquivos" className="mt-8">
      <h2 id="arquivos" className="text-muted-foreground text-[11.5px] font-semibold uppercase tracking-[0.08em]">
        Fotos e documentos
      </h2>

      {files.length > 0 ? (
        <ul className="border-border bg-card divide-border mt-2 divide-y overflow-hidden rounded-[16px] border">
          {files.map((f) => (
            <li key={f.id} className="flex items-center gap-3 px-3 py-1.5">
              <span aria-hidden className="bg-secondary flex size-10 shrink-0 items-center justify-center rounded-[12px]">
                {f.kind === "photo" ? <ImageIcon size={18} strokeWidth={1.75} /> : <FileText size={18} strokeWidth={1.75} />}
              </span>
              <a href={`/casa/equipamentos/arquivo/${f.id}`} target="_blank" rel="noopener noreferrer" className="flex min-h-11 min-w-0 flex-1 items-center text-[14px] font-medium underline-offset-4 hover:underline">
                <span className="truncate">{f.name}</span>
              </a>
              {manager || f.uploadedBy === userId ? (
              <ConfirmDialog
                trigger={
                  <button type="button" aria-label={`Apagar ${f.name}`} className="text-muted-foreground focus-visible:ring-ring flex size-11 shrink-0 items-center justify-center rounded-[12px] outline-none hover:bg-[#FEF3F2] hover:text-[#B42318] focus-visible:ring-2">
                    <Trash2 size={18} strokeWidth={1.75} aria-hidden />
                  </button>
                }
                title="Apagar arquivo"
                description={`Apagar “${f.name}”? Não dá para desfazer.`}
                confirmLabel="Apagar"
                destructive
                onConfirm={() => remove(f.id)}
              />
              ) : null}
            </li>
          ))}
        </ul>
      ) : null}

      {allowed ? (
        <>
          <input
            ref={input}
            type="file"
            accept={MIME_TYPES.join(",")}
            className="sr-only"
            tabIndex={-1}
            aria-label="Escolher arquivo"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void upload(f);
            }}
          />
          <button
            type="button"
            disabled={busy}
            onClick={() => input.current?.click()}
            className="border-border bg-card focus-visible:ring-ring mt-2 flex min-h-12 w-full items-center justify-center gap-2 rounded-[12px] border border-dashed text-[14px] font-semibold outline-none focus-visible:ring-2 disabled:text-[#4A4550]"
          >
            <Paperclip size={17} strokeWidth={1.75} aria-hidden />
            {busy ? "Enviando…" : "Adicionar foto ou PDF"}
          </button>
          <p className="text-muted-foreground mt-1.5 px-1 text-[12.5px]">Nota fiscal, manual ou foto da etiqueta. Até 10 MB.</p>
        </>
      ) : (
        <div className="border-border bg-card mt-2 flex gap-3 rounded-[16px] border p-4">
          <span aria-hidden className="bg-secondary flex size-10 shrink-0 items-center justify-center rounded-[12px]">
            <Lock size={18} strokeWidth={1.75} />
          </span>
          <div>
            <p className="text-[14px] font-semibold">Fotos e documentos são do plano PRO</p>
            <p className="text-muted-foreground mt-0.5 text-[13px] leading-snug">No grátis você cadastra o equipamento, a garantia e o histórico de consertos.</p>
          </div>
        </div>
      )}

      {error ? (
        <p role="alert" className="mt-2 px-1 text-[13px] text-[#912018]">
          {error}
        </p>
      ) : null}
    </section>
  );
}
