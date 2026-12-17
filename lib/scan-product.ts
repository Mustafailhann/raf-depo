import {
  clamp,
  contrast,
  crop,
  decodeFile,
  full,
  productRect,
  straighten,
  turn,
  type ReadLine,
  type Rect,
} from "./box-image";
import { labelHeading, readLabel } from "./read-label";
import { fold, type StockGroup } from "./stock";
import type { Worker } from "tesseract.js";

type Label = ReturnType<typeof readLabel>;
const emptyLabel = readLabel([]);

function labelArea(heading: Rect, field: "brand" | "model"): Rect {
  const x = clamp(heading.x - 0.045);
  const w = Math.min(1 - x, clamp(heading.w + 0.09, 0.29, 0.49));
  const end = heading.y + heading.h;
  const y = field === "brand" ? clamp(heading.y - 0.34) : clamp(end - 0.01);
  const bottom = field === "brand" ? heading.y + 0.015 : end + 0.3;
  return { x, y, w, h: clamp(bottom) - y };
}

function fieldOnly(label: Label, field: "brand" | "model"): Label {
  return {
    ...emptyLabel,
    [field]: label[field],
    evidence: { ...emptyLabel.evidence, [field]: label.evidence[field] },
  };
}

function labelScore({ evidence }: Label) {
  return (
    Math.min(evidence.brand, 180) * 0.55 +
    Math.min(evidence.model, 140) +
    Math.min(evidence.productName, 180) * 0.65
  );
}

function completeLabel({ evidence }: Label) {
  return (
    evidence.brand >= 120 &&
    evidence.model >= 75 &&
    evidence.productName >= 130
  );
}

function mergeLabels(first: Label, second: Label): Label {
  if (
    first.evidence.brand >= 120 &&
    second.evidence.brand >= 120 &&
    fold(first.brand) !== fold(second.brand)
  )
    return labelScore(first) >= labelScore(second) ? first : second;

  const prefer = (field: keyof Label["evidence"]) =>
    second.evidence[field] > first.evidence[field] ? second : first;
  const brand = prefer("brand"),
    model = prefer("model"),
    name = prefer("productName");
  return {
    brand: brand.brand,
    model: model.model,
    productName: name.productName,
    evidence: {
      brand: brand.evidence.brand,
      model: model.evidence.model,
      productName: name.evidence.productName,
    },
  };
}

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
  const empty = { lines: [] as ReadLine[], profile: emptyLabel, text: "" };
  let result = {
    ...empty,
    source: base,
    error: "",
  };
  let worker: Worker | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let expired = false;
  let rejectOnAbort: (() => void) | undefined;
  const stop = () => {
    void worker?.terminate();
    rejectOnAbort?.();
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
      const read = async (input: HTMLCanvasElement, region: Rect = full) => {
        if (!worker || signal.aborted || expired) return empty;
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
                  x: region.x + (x0 / input.width) * region.w,
                  y: region.y + (y0 / input.height) * region.h,
                  w: ((x1 - x0) / input.width) * region.w,
                  h: ((y1 - y0) / input.height) * region.h,
                },
              };
            }),
          ),
        );
        return { lines, profile: readLabel(lines, stock), text: data.text.trim() };
      };
      update("Marka, ürün adı ve model okunuyor…");
      for (const step of initial === 3 ? [3, 0, 1, 2] : [0, 3, 1, 2]) {
        if (signal.aborted || expired) return;
        const source = turn(base, step);
        const plain = await read(source);
        let { lines, profile, text } = plain;
        let heading = labelHeading(lines);
        let headingSource = source;
        const remember = () => {
          const score = labelScore(profile);
          const bestScore = labelScore(result.profile);
          if (score > bestScore || (score === bestScore && text.length > result.text.length))
            result = { source, lines, profile, text, error: "" };
        };
        remember();
        // Correcting the box shape can distort small letters on the model label.
        if (
          !completeLabel(profile) &&
          image !== base &&
          (step === initial || profile.evidence.productName >= 130)
        ) {
          update("Orijinal fotoğraftaki yazılar karşılaştırılıyor…");
          const uncorrected = turn(image, step);
          const original = await read(uncorrected);
          const originalHeading = labelHeading(original.lines);
          if (
            originalHeading &&
            (!heading || originalHeading.conf > heading.conf)
          ) {
            heading = originalHeading;
            headingSource = uncorrected;
          }
          profile = mergeLabels(profile, original.profile);
          if (!text || original.profile.evidence.model > plain.profile.evidence.model)
            text = original.text || text;
          remember();
        }
        if (!completeLabel(profile) && !signal.aborted && !expired) {
          const enhanced = await read(contrast(source));
          if (!heading) heading = labelHeading(enhanced.lines);
          profile = mergeLabels(profile, enhanced.profile);
          if (enhanced.lines.length > lines.length) lines = enhanced.lines;
          if (!text) text = enhanced.text;
          remember();
        }
        if (heading && !signal.aborted && !expired) {
          for (const [field, minimum] of [
            ["brand", 120],
            ["model", 75],
          ] as const) {
            if (profile.evidence[field] >= minimum) continue;
            const region = labelArea(heading.box, field);
            if (region.h < 0.06) continue;
            update("Küçük etiket yazıları büyütülerek okunuyor…");
            const detail = await read(
              crop(headingSource, region, 1150, 5),
              region,
            );
            const candidate = fieldOnly(detail.profile, field);
            const previous = profile[field];
            profile = mergeLabels(profile, candidate);
            if (
              profile[field] &&
              profile[field] !== previous &&
              !fold(text).includes(fold(profile[field]))
            )
              text = [text, detail.text].filter(Boolean).join("\n\n");
            remember();
          }
        }
        if (completeLabel(profile)) break;
        update("Yazının yönü kontrol ediliyor…");
      }
    };
    await Promise.race([
      recognize(),
      new Promise<void>((_, reject) => {
        timer = setTimeout(() => {
          expired = true;
          reject(Error());
        }, 45000);
        rejectOnAbort = () => reject(Error());
      }),
    ]);
  } catch {
    result.error =
      "Okuma tamamlanamadı. Eksik bilgileri elle girin veya fotoğrafı tekrar çekin.";
  } finally {
    clearTimeout(timer);
    signal.removeEventListener("abort", stop);
    void worker?.terminate();
  }
  if (signal.aborted) throw new Error("İptal edildi");
  const rect = productRect(result.source, result.lines);
  if (result.profile.evidence.model < 75)
    result.profile = { ...result.profile, model: "" };
  return { ...result, rect };
}
