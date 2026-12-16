export class PhotoMetadataError extends Error {}

const OUTPUT: Record<string, { type: string; ext: string }> = {
  "image/jpeg": { type: "image/jpeg", ext: "jpg" },
  "image/png": { type: "image/png", ext: "png" },
  "image/webp": { type: "image/webp", ext: "webp" },
  "image/heic": { type: "image/jpeg", ext: "jpg" },
};

/**
 * Redesenha a foto antes do envio. O arquivo novo tem só os pixels (já na orientação certa): EXIF,
 * com a localização GPS e o modelo do celular, fica para trás. PDF passa sem mudança.
 * Se o navegador não consegue abrir a foto, o envio é recusado em vez de subir com os metadados.
 */
export async function stripPhotoMetadata(file: File): Promise<File> {
  const output = OUTPUT[file.type];
  if (!output) return file;

  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new PhotoMetadataError("Não conseguimos preparar essa foto neste aparelho. Envie em JPG ou PNG.");
  }

  try {
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext("2d");
    if (!context) throw new PhotoMetadataError("Não conseguimos preparar essa foto. Tente de novo.");
    context.drawImage(bitmap, 0, 0);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, output.type, 0.88));
    if (!blob) throw new PhotoMetadataError("Não conseguimos preparar essa foto. Tente de novo.");
    // Navegador sem encoder de WebP devolve PNG: o tipo e a extensão seguem o que saiu.
    const final = blob.type === "image/png" ? OUTPUT["image/png"]! : output;
    const base = file.name.replace(/\.[^.]+$/, "") || "foto";
    return new File([blob], `${base}.${final.ext}`, { type: final.type });
  } finally {
    bitmap.close();
  }
}
