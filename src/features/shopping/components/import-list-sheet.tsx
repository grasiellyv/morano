"use client";

import { useRef, useState } from "react";
import { Camera, ClipboardList, ImageUp, TriangleAlert } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import type { ShoppingCategory } from "@/features/shopping/queries-categories";
import { importItems } from "@/features/shopping/import/actions";
import { UNITS, type ImportItem } from "@/features/shopping/import/parse";
import type { ShoppingUnit } from "@/features/shopping/suggest";
import type { ImportReadResponse } from "@/app/api/compras/importar/route";

type Row = Omit<ImportItem, "quantity"> & { key: number; quantity: string; checked: boolean };

const selectClass =
  "h-9 min-w-0 rounded-lg border border-input bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50";

/** Reduz a foto no aparelho: envio mais rápido e menos tokens de imagem. */
async function toJpegBase64(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas indisponível");
  // Print com fundo transparente viraria preto no JPEG.
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return canvas.toDataURL("image/jpeg", 0.8).split(",")[1]!;
}

type Props = {
  categories: ShoppingCategory[];
  onImported: () => void;
};

export function ImportListSheet({ categories, onImported }: Props) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<"lendo" | "salvando" | null>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);

  async function read(body: unknown) {
    setError(null);
    setBusy("lendo");
    try {
      const res = await fetch("/api/compras/importar", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = (await res.json()) as ImportReadResponse;
      if (!data.ok) return setError(data.message);
      if (data.items.length === 0) return setError("Não encontrei nenhum produto aí. Tente outra foto ou cole a lista.");
      setNotice(data.notice ?? null);
      setRows(data.items.map((item, key) => ({ ...item, key, quantity: String(item.quantity).replace(".", ","), checked: !item.unsure })));
    } catch {
      setError("Não consegui ler agora. Confira a internet e tente de novo.");
    } finally {
      setBusy(null);
    }
  }

  async function onFile(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    let data: string;
    try {
      data = await toJpegBase64(file);
    } catch {
      return setError("Não consegui abrir essa imagem. Tente outra.");
    }
    await read({ image: { data, mediaType: "image/jpeg" } });
  }

  function update(key: number, patch: Partial<Row>) {
    setRows((current) => current?.map((r) => (r.key === key ? { ...r, ...patch } : r)) ?? null);
  }

  async function save() {
    if (!rows) return;
    const chosen = rows
      .filter((r) => r.checked)
      .map((r) => ({ name: r.name, quantity: Number(r.quantity.replace(",", ".")), unit: r.unit, categoryId: r.categoryId }));
    setError(null);
    setBusy("salvando");
    try {
      const res = await importItems(chosen);
      if (!res.ok) return setError(res.message);
      const done = res.added + res.merged;
      if (done > 0) {
        toast.success(
          `${done} ${done === 1 ? "item foi" : "itens foram"} para a lista.` +
            (res.merged > 0 ? ` ${res.merged} já ${res.merged === 1 ? "estava e teve a quantidade somada" : "estavam e tiveram a quantidade somada"}.` : ""),
        );
      }
      if (res.conflicts.length > 0) toast.warning(`Já estavam na lista com outra unidade, não mexi: ${res.conflicts.join(", ")}.`);
      if (res.failed.length > 0) toast.error(`Não consegui adicionar: ${res.failed.join(", ")}.`);
      setOpen(false);
      setRows(null);
      setText("");
      setNotice(null);
      onImported();
    } catch {
      setError("Não consegui salvar agora. Confira a internet e tente de novo.");
    } finally {
      setBusy(null);
    }
  }

  const count = rows?.filter((r) => r.checked).length ?? 0;
  const groups = rows
    ? [...categories.map((c) => ({ id: c.id as string | null, name: c.name })), { id: null, name: "Sem categoria" }]
        .map((g) => ({ ...g, rows: rows.filter((r) => r.categoryId === g.id) }))
        .filter((g) => g.rows.length > 0)
    : [];

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger className="ibtn" aria-label="Importar lista">
        <ClipboardList size={18} strokeWidth={2.2} aria-hidden />
      </SheetTrigger>
      <SheetContent aria-describedby={undefined}>
        <SheetTitle className="mb-4 text-[17px] font-semibold">
          {rows ? `${rows.length} ${rows.length === 1 ? "item encontrado" : "itens encontrados"}` : "Importar lista"}
        </SheetTitle>

        {error ? (
          <p role="alert" className="mb-3 flex items-start gap-2 text-[13px] text-destructive">
            <TriangleAlert size={16} className="mt-0.5 shrink-0" aria-hidden />
            {error}
          </p>
        ) : null}

        {rows ? (
          <div>
            {notice ? <p className="mb-3 rounded-xl bg-secondary p-3 text-[12.5px]">{notice}</p> : null}
            <div className="max-h-[52dvh] space-y-4 overflow-y-auto">
              {groups.map((group) => (
                <section key={group.id ?? "none"}>
                  <h3 className="mb-2 text-[12.5px] font-semibold text-muted-foreground">{group.name}</h3>
                  <ul className="space-y-2">
                    {group.rows.map((row) => (
                      <li key={row.key} className={`rounded-xl border border-border p-2 ${row.checked ? "" : "bg-secondary/50"}`}>
                        <div className="flex items-center gap-2">
                          <label className="flex size-9 shrink-0 items-center justify-center">
                            <input
                              type="checkbox"
                              className="size-5 accent-[var(--nav-active)]"
                              aria-label={`Incluir ${row.name}`}
                              checked={row.checked}
                              onChange={(e) => update(row.key, { checked: e.target.checked })}
                            />
                          </label>
                          <Input
                            aria-label={`Nome de ${row.name}`}
                            value={row.name}
                            maxLength={120}
                            onChange={(e) => update(row.key, { name: e.target.value })}
                          />
                        </div>
                        <div className="mt-2 grid grid-cols-[4.5rem_6rem_minmax(0,1fr)] gap-2 pl-11">
                          <Input
                            aria-label={`Quantidade de ${row.name}`}
                            inputMode="decimal"
                            value={row.quantity}
                            onChange={(e) => update(row.key, { quantity: e.target.value })}
                          />
                          <select
                            className={selectClass}
                            aria-label={`Unidade de ${row.name}`}
                            value={row.unit}
                            onChange={(e) => update(row.key, { unit: e.target.value as ShoppingUnit })}
                          >
                            {UNITS.map((u) => (
                              <option key={u} value={u}>{u}</option>
                            ))}
                          </select>
                          <select
                            className={selectClass}
                            aria-label={`Categoria de ${row.name}`}
                            value={row.categoryId ?? ""}
                            onChange={(e) => update(row.key, { categoryId: e.target.value || null })}
                          >
                            <option value="">Sem categoria</option>
                            {categories.map((c) => (
                              <option key={c.id} value={c.id}>{c.name}</option>
                            ))}
                          </select>
                        </div>
                        {row.unsure ? <p className="mt-1 pl-11 text-[11.5px] text-muted-foreground">confere esse</p> : null}
                      </li>
                    ))}
                  </ul>
                </section>
              ))}
            </div>
            <div className="mt-4 flex gap-2">
              <Button type="button" variant="outline" disabled={busy !== null} onClick={() => { setRows(null); setError(null); }}>
                Voltar
              </Button>
              <Button type="button" className="flex-1" disabled={busy !== null || count === 0} onClick={save}>
                {busy === "salvando" ? "Adicionando…" : `Adicionar ${count} ${count === 1 ? "item" : "itens"}`}
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <label className="block text-[12.5px] font-semibold" htmlFor="import-text">
              Cole a sua lista
            </label>
            <textarea
              id="import-text"
              className="min-h-32 w-full rounded-xl border border-input bg-background p-3 text-base outline-none focus-visible:ring-2 focus-visible:ring-ring"
              placeholder={"2kg arroz\nleite 6\ndetergente"}
              maxLength={6000}
              value={text}
              disabled={busy !== null}
              onChange={(e) => setText(e.target.value)}
            />
            <Button type="button" className="w-full" disabled={busy !== null || !text.trim()} onClick={() => read({ text })}>
              {busy === "lendo" ? "Lendo a lista…" : "Organizar lista"}
            </Button>
            <div className="grid grid-cols-2 gap-2">
              <Button type="button" variant="outline" disabled={busy !== null} onClick={() => cameraRef.current?.click()}>
                <Camera size={16} aria-hidden /> Tirar foto
              </Button>
              <Button type="button" variant="outline" disabled={busy !== null} onClick={() => galleryRef.current?.click()}>
                <ImageUp size={16} aria-hidden /> Foto ou print
              </Button>
            </div>
            <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={onFile} />
            <input ref={galleryRef} type="file" accept="image/*" hidden onChange={onFile} />
            <p className="text-[11.5px] text-muted-foreground">
              Do Notas ou do WhatsApp: copie a lista e cole aqui, ou mande um print. O texto ou a foto é lido por IA e você confere tudo antes de adicionar.
            </p>
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
