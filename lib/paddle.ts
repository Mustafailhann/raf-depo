import { full, type ReadLine, type Rect } from "./box-image";

type DetectedLine = { text: string; score: number; poly: [number, number][] };

// A scan owns its worker. Termination also cancels pending model downloads
// and releases both the OpenCV and ONNX heaps on memory-limited browsers.
export function paddleReader(signal: AbortSignal) {
  signal.throwIfAborted();
  const worker = new Worker("/ocr/pp6-1/worker.js", { type: "module" });
  let cancel: (() => void) | undefined;
  function close() {
    signal.removeEventListener("abort", close);
    worker.terminate();
    cancel?.();
  }
  signal.addEventListener("abort", close, { once: true });
  async function read(
    canvas: HTMLCanvasElement,
    region: Rect = full,
    detail = false,
  ) {
    signal.throwIfAborted();
    const { width, height } = canvas;
    const image = canvas.getContext("2d")!.getImageData(0, 0, width, height);
    const items = await new Promise<DetectedLine[]>((resolve, reject) => {
      cancel = () => reject(new Error("Tarama durduruldu."));
      worker.onerror = worker.onmessageerror = cancel;
      worker.onmessage = ({ data }) => {
        if (data.error) reject(new Error("Okuyucu başlatılamadı."));
        else resolve(data.items);
      };
      worker.postMessage({ image, detail }, [image.data.buffer]);
    });
    return items.map(({ text, score, poly }): ReadLine => {
      const xs = poly.map(([x]) => x / width);
      const ys = poly.map(([, y]) => y / height);
      return {
        text: text.trim(),
        conf: score * 100,
        box: {
          x: region.x + Math.min(...xs) * region.w,
          y: region.y + Math.min(...ys) * region.h,
          w: (Math.max(...xs) - Math.min(...xs)) * region.w,
          h: (Math.max(...ys) - Math.min(...ys)) * region.h,
        },
      };
    });
  }
  return { read, close };
}
