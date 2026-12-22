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
import { GlareError, hasGlare } from "./glare";
import { packageDetails, readableLines } from "./package-details";
import { paddleReader } from "./paddle";
import { labelHeading, readLabel } from "./read-label";
import { fold, type StockGroup } from "./stock";
import type { Worker as TesseractWorker } from "tesseract.js";

type Reader = (
  input: HTMLCanvasElement,
  region?: Rect,
  detail?: boolean,
) => Promise<ReadLine[]>;

function labelArea(heading: Rect, field: "brand" | "model"): Rect {
  const x = clamp(heading.x - 0.045);
  const w = Math.min(1 - x, clamp(heading.w + 0.09, 0.29, 0.49));
  const end = heading.y + heading.h;
  const y = field === "brand" ? clamp(heading.y - 0.34) : clamp(end - 0.01);
  const bottom = field === "brand" ? heading.y + 0.015 : end + 0.3;
  return { x, y, w, h: clamp(bottom) - y };
}

function assessment(lines: ReadLine[], stock: StockGroup[]) {
  const profile = readLabel(lines, stock);
  const { evidence } = profile;
  const details = packageDetails(lines);
  if (evidence.model < 75) profile.model = "";
  if (evidence.brand < 58) profile.brand = "";
  const score =
    Math.min(evidence.brand, 180) * 0.55 +
    Math.min(evidence.model, 140) +
    Math.min(evidence.productName, 180) * 0.65 +
    (details.size ? 24 : 0) +
    (details.protection ? 12 : 0) +
    Math.min(8, lines.filter((l) => l.conf >= 85 && l.text.length > 2).length);
  return { lines, profile, details, score };
}

// A second pass may uncover a heading but should not silently select one of
// two different model numbers. Preserve only readings supported by the image.
function combine(first: ReadLine[], more: ReadLine[], stock: StockGroup[]) {
  const a = readLabel(first, stock),
    b = readLabel(more, stock);
  if (
    a.evidence.brand >= 120 &&
    b.evidence.brand >= 120 &&
    fold(a.brand) !== fold(b.brand)
  )
    return first;
  return readableLines([...first, ...more]);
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
  signal.throwIfAborted();
  update("Parlama kontrol ediliyor…");
  const base = straighten(image);
  // Rectification can interpolate away narrow highlights. Inspect both views
  // before starting either recognizer, even for a supplementary photo.
  for (const canvas of new Set([base, image])) {
    const { width, height } = canvas;
    const pixels = canvas
      .getContext("2d", { willReadFrequently: true })!
      .getImageData(0, 0, width, height);
    if (hasGlare(pixels.data, width, height)) throw new GlareError();
  }
  let best = { ...assessment([], stock), source: base };
  let error = "";
  const process = async (
    read: Reader,
    active: AbortSignal,
    fallback: boolean,
  ) => {
    // Browsers apply EXIF orientation when decoding. Portrait photos of upright
    // packages are common. Rotate only if there is little readable evidence.
    for (const step of [0, 3, 1, 2]) {
      active.throwIfAborted();
      if (step) update("Yazının yönü kontrol ediliyor…");
      const source = turn(base, step);
      const input = fallback ? crop(source, full, 1750) : source;
      let lines = readableLines(await read(input));
      const remember = () => {
        active.throwIfAborted();
        const result = assessment(lines, stock);
        if (
          result.score > best.score ||
          (result.score === best.score && lines.length > best.lines.length)
        )
          best = { ...result, source };
        return result;
      };
      let current = remember();
      const reliable = () =>
        current.profile.evidence.brand >= 120 ||
        current.profile.evidence.productName >= 130 ||
        current.profile.model ||
        current.details.size ||
        current.details.protection;
      if (step === 0 && base !== image && !reliable()) {
        update("Orijinal fotoğraf karşılaştırılıyor…");
        const original = readableLines(
          await read(fallback ? crop(image, full, 1750) : image),
        );
        const other = assessment(original, stock);
        if (other.score > best.score) best = { ...other, source: image };
        if (
          other.profile.brand &&
          (other.profile.model || other.profile.productName)
        )
          return;
      }
      if (!reliable() && step === 0 && fallback) {
        lines = combine(
          lines,
          readableLines(await read(contrast(input))),
          stock,
        );
        current = remember();
      }
      if (
        !reliable() &&
        lines.filter((l) => l.conf >= 85 && l.text.length > 3).length < 3
      )
        continue;

      const heading = labelHeading(lines);
      if (heading && !current.details.size) {
        for (const field of ["brand", "model"] as const) {
          if (current.profile[field]) continue;
          const region = labelArea(heading.box, field);
          if (region.h < 0.06) continue;
          update("Küçük etiket yazıları büyütülüyor…");
          const detail = await read(
            crop(source, region, 1100, 4),
            region,
            true,
          );
          const candidate = readLabel(detail, stock);
          if (
            !candidate[field] ||
            candidate.evidence[field] < (field === "brand" ? 120 : 75)
          )
            continue;
          lines = combine(lines, detail, stock);
          current = remember();
        }
      }
      if (reliable()) return;
    }
  };

  async function run(fallback: boolean) {
    const controller = new AbortController();
    const abort = () => controller.abort();
    signal.addEventListener("abort", abort, { once: true });
    const active = controller.signal;
    const timeout = setTimeout(abort, fallback ? 25000 : 45000);
    let tess: TesseractWorker | undefined;
    let reader: ReturnType<typeof paddleReader> | undefined;
    const recognize = async () => {
      if (!fallback) {
        update("Yazılar okunuyor. İlk taramada dil modeli indirilebilir…");
        reader = paddleReader(active);
        return process(reader.read, active, false);
      }
      update("Türkçe ve İngilizce yedek okuyucu deneniyor…");
      const { createWorker, PSM } = await import("tesseract.js");
      const path = window.location.origin + "/ocr";
      active.throwIfAborted();
      tess = await createWorker(["eng", "tur"], 1, {
        workerPath: path + "/worker.min.js",
        workerBlobURL: false,
        corePath: path,
        langPath: path,
        cacheMethod: "readOnly",
        errorHandler: () => {},
      });
      if (active.aborted) return void tess.terminate();
      await tess.setParameters({
        tessedit_pageseg_mode: PSM.SPARSE_TEXT,
        user_defined_dpi: "200",
      });
      const read: Reader = async (input, region = full) => {
        active.throwIfAborted();
        const { data } = await tess!.recognize(
          input,
          {},
          { text: true, blocks: true },
        );
        return (data.blocks || []).flatMap((block) =>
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
      };
      return process(read, active, true);
    };
    try {
      await Promise.race([
        recognize(),
        new Promise<never>((_, reject) =>
          active.addEventListener("abort", () => reject(active.reason), {
            once: true,
          }),
        ),
      ]);
    } finally {
      clearTimeout(timeout);
      signal.removeEventListener("abort", abort);
      reader?.close();
      void tess?.terminate();
    }
  }
  try {
    await run(false);
    if (!best.lines.length) throw new Error("Metin bulunamadı");
  } catch {
    signal.throwIfAborted();
    if (
      !best.profile.brand &&
      !best.profile.model &&
      !best.profile.productName
    ) {
      try {
        await run(true);
      } catch {
        error =
          "Okuma tamamlanamadı. Etiketi yakından tarayın veya bilgileri elle girin.";
      }
    }
  }
  signal.throwIfAborted();
  return {
    ...best,
    error,
    text: best.lines.map((l) => l.text).join("\n"),
    rect: productRect(best.source, best.lines),
  };
}
