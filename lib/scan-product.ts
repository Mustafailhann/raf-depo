import {
  contrast,
  crop,
  decodeFile,
  full,
  productRect,
  straighten,
  turn,
  type ReadLine,
} from "./box-image";
import { readLabel } from "./read-label";
import type { StockGroup } from "./stock";
import type { Worker } from "tesseract.js";

export async function scanProduct(
  file: File,
  stock: StockGroup[],
  signal: AbortSignal,
  update: (s: string) => void,
) {
  update("Kutu kenarları bulunuyor…");
  const image = await decodeFile(file);
  if (Math.min(image.width, image.height) < 70)
    throw Error("Fotoğraf çok küçük. Daha net bir fotoğraf deneyin.");
  if (signal.aborted) throw new Error("İptal edildi");
  const base = straighten(image);
  const initial = base.height > base.width * 1.22 ? 3 : 0;
  let result = {
    source: base,
    lines: [] as ReadLine[],
    profile: readLabel([]),
    error: "",
  };
  let worker: Worker | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const stop = () => {
    void worker?.terminate();
  };
  signal.addEventListener("abort", stop, { once: true });
  try {
    const recognize = async () => {
      update("Yazı okuyucu hazırlanıyor…");
      const { createWorker, PSM } = await import("tesseract.js");
      const path = window.location.origin + "/ocr";
      worker = await createWorker(["eng", "tur"], 1, {
        workerPath: path + "/worker.min.js",
        workerBlobURL: false,
        corePath: path,
        langPath: path,
        cacheMethod: "readOnly",
        errorHandler: () => {},
      });
      if (signal.aborted || expired) {
        stop();
        return;
      }
      await worker.setParameters({
        tessedit_pageseg_mode: PSM.SPARSE_TEXT,
        user_defined_dpi: "200",
      });
      const read = async (source: HTMLCanvasElement, enhance: boolean) => {
        if (!worker || signal.aborted || expired) return;
        const input = enhance ? contrast(source) : crop(source, full, 1650);
        const { data } = await worker.recognize(
          input,
          {},
          { text: true, blocks: true },
        );
        const lines: ReadLine[] = (data.blocks || []).flatMap((block) =>
          block.paragraphs.flatMap((p) =>
            p.lines.map((l) => {
              const { x0, y0, x1, y1 } = l.bbox;
              return {
                text: l.text.trim(),
                conf: l.confidence,
                box: {
                  x: x0 / input.width,
                  y: y0 / input.height,
                  w: (x1 - x0) / input.width,
                  h: (y1 - y0) / input.height,
                },
              };
            }),
          ),
        );
        const profile = readLabel(lines, stock);
        if (profile.score > result.profile.score)
          result = { source, lines, profile, error: "" };
      };
      update("Marka, ürün adı ve model okunuyor…");
      for (const step of initial === 3 ? [3, 0, 1, 2] : [0, 3, 1, 2]) {
        if (signal.aborted || expired) return;
        const source = turn(base, step);
        await read(source, true);
        if (
          result.profile.score >= 142 ||
          (result.profile.model &&
            result.profile.brand &&
            result.profile.score > 110)
        )
          break;
        update("Yazının yönü kontrol ediliyor…");
      }
      if (
        !signal.aborted &&
        !expired &&
        (!result.profile.model ||
          !result.profile.brand ||
          !result.profile.productName)
      ) {
        update("Etiket ikinci kez okunuyor…");
        await read(result.source, false);
      }
    };
    let expired = false;
    await Promise.race([
      recognize(),
      new Promise<void>((_, reject) => {
        timer = setTimeout(() => {
          expired = true;
          reject(Error());
        }, 45000);
        signal.addEventListener("abort", () => reject(Error()), { once: true });
      }),
    ]);
  } catch {
    result.error =
      "Okuma tamamlanamadı. Eksik bilgileri elle girin veya fotoğrafı tekrar çekin.";
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", stop);
    stop();
  }
  if (signal.aborted) throw new Error("İptal edildi");
  const rect = productRect(result.source, result.lines);
  return { ...result, rect };
}
