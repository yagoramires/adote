import { deleteObject, getDownloadURL, ref, uploadBytes } from "firebase/storage";
import { storage } from "@/lib/firebase/client";
import { dimensoes, recorteCapa } from "@/lib/medidas";
import type { Foto } from "@/lib/tipos";

function paraBlob(canvas: HTMLCanvasElement, tipo: string, qualidade: number) {
  return new Promise<Blob | null>((ok) => canvas.toBlob(ok, tipo, qualidade));
}

async function abrir(arquivo: File) {
  try {
    return await createImageBitmap(arquivo);
  } catch {
    // ex.: HEIC no Chrome desktop
    throw new Error(`Não deu para abrir "${arquivo.name}". Envie a foto em JPG ou PNG.`);
  }
}

/** Foto em WebP até 1600px (JPEG no Safari, que não gera WebP) + JPEG 1200×630 para a prévia no WhatsApp. */
export async function comprimir(arquivo: File) {
  const img = await abrir(arquivo);

  const { w, h } = dimensoes(img.width, img.height, 1600);
  const c = Object.assign(document.createElement("canvas"), { width: w, height: h });
  c.getContext("2d")!.drawImage(img, 0, 0, w, h);
  let foto = await paraBlob(c, "image/webp", 0.8);
  if (foto?.type !== "image/webp") foto = await paraBlob(c, "image/jpeg", 0.82);

  const og = Object.assign(document.createElement("canvas"), { width: 1200, height: 630 });
  const r = recorteCapa(img.width, img.height, 1200, 630);
  og.getContext("2d")!.drawImage(img, r.sx, r.sy, r.sw, r.sh, 0, 0, 1200, 630);
  const ogBlob = await paraBlob(og, "image/jpeg", 0.8);

  img.close();
  if (!foto || !ogBlob) throw new Error("Não deu para processar a foto.");
  return { foto, og: ogBlob };
}

async function subir(caminho: string, blob: Blob) {
  const r = ref(storage, caminho);
  await uploadBytes(r, blob, { contentType: blob.type, cacheControl: "public, max-age=31536000, immutable" });
  return getDownloadURL(r);
}

export async function enviarFoto(animalId: string, arquivo: File): Promise<Foto> {
  const { foto, og } = await comprimir(arquivo);
  const id = crypto.randomUUID();
  const ext = foto.type === "image/webp" ? "webp" : "jpg";
  const [url, ogUrl] = await Promise.all([
    subir(`animais/${animalId}/${id}.${ext}`, foto),
    subir(`animais/${animalId}/${id}-og.jpg`, og),
  ]);
  return { url, og: ogUrl };
}

export async function enviarFotoSimples(animalId: string, arquivo: File) {
  const { foto } = await comprimir(arquivo);
  return subir(`animais/${animalId}/${crypto.randomUUID()}.${foto.type === "image/webp" ? "webp" : "jpg"}`, foto);
}

/** Apaga do Storage; ignora arquivo que já não existe e links de fora (colados à mão). */
export async function apagarArquivos(urls: string[]) {
  await Promise.all(
    urls.filter((u) => new URL(u).hostname === "firebasestorage.googleapis.com").map((u) =>
      deleteObject(ref(storage, u)).catch((e) => {
        if (e?.code !== "storage/object-not-found") throw e;
      }),
    ),
  );
}

export function mensagemErroFoto(e: unknown) {
  if ((e as { code?: string })?.code?.startsWith("storage/"))
    return "O envio de fotos falhou. Se o plano Blaze ainda não foi ativado, o Storage não existe e as fotos ficam desligadas.";
  return e instanceof Error ? e.message : "Não deu para enviar a foto.";
}
