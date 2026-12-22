// One cancellable worker per scan. Pass raw pixels to OpenCV to avoid relying
// on OffscreenCanvas or DOM APIs in the worker, including on mobile Safari.
import cv from "@techstark/opencv-js";
import { PaddleOCR } from "@paddleocr/paddleocr-js";

const assets = new URL("./", self.location.href).href;
let engine;
self.onmessage = async ({ data: { image, detail } }) => {
  try {
    engine ??= await PaddleOCR.create({
      textDetectionModelName: "PP-OCRv6_small_det",
      textDetectionModelAsset: { url: assets + "det.tar" },
      textRecognitionModelName: "PP-OCRv6_small_rec",
      textRecognitionModelAsset: { url: assets + "rec.tar" },
      textRecognitionBatchSize: 3,
      ortOptions: { backend: "wasm", numThreads: 1, wasmPaths: assets },
    });
    const mat = cv.matFromImageData(image);
    try {
      const [result] = await engine.predict(mat, {
        textDetLimitType: "max",
        textDetLimitSideLen: 1024,
        textDetThresh: detail ? 0.09 : 0.2,
        textDetBoxThresh: detail ? 0.2 : 0.45,
        textDetUnclipRatio: 1.4,
        textRecScoreThresh: detail ? 0.82 : 0.65,
      });
      self.postMessage({ items: result.items });
    } finally {
      mat.delete();
    }
  } catch {
    self.postMessage({ error: true });
  }
};
