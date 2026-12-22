import { copyFileSync, mkdirSync } from "node:fs";
const directory = "public/ocr/";
mkdirSync(directory, { recursive: true });
for (const file of [
  "tesseract.js/dist/worker.min.js",
  "tesseract.js/dist/worker.min.js.LICENSE.txt",
  "tesseract.js-core/tesseract-core-lstm.wasm.js",
  "tesseract.js-core/tesseract-core-simd-lstm.wasm.js",
]) {
  copyFileSync("node_modules/" + file, directory + file.split("/").at(-1));
}
copyFileSync(
  "node_modules/tesseract.js-core/LICENSE",
  directory + "license.txt",
);
copyFileSync(
  "node_modules/zxing-wasm/dist/writer/zxing_writer.wasm",
  "public/zxing_writer.wasm",
);

// Build the single-threaded WASM entry so phones need no cross-origin
// isolation or WebGPU. All runtime assets come from this deployment.
import { build } from "esbuild";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
const pp = directory + "pp6-1/";
for (const [file, sha] of Object.entries({
  "det.tar": "d218f6fbf0f1c23d2161bd6ac7f5eaa6104fa89955c09290497e31008e2618e4",
  "rec.tar": "d267ab077a44a0eedb1ea8f8c542d263f211de8e9d7a029bf9fcfff7e5a88fb1",
})) {
  if (
    createHash("sha256")
      .update(readFileSync(pp + file))
      .digest("hex") !== sha
  )
    throw Error("Invalid PaddleOCR model: " + file);
}
for (const file of [
  "ort-wasm-simd-threaded.wasm",
  "ort-wasm-simd-threaded.mjs",
])
  copyFileSync("node_modules/onnxruntime-web/dist/" + file, pp + file);
await build({
  entryPoints: ["scripts/paddle-worker.mjs"],
  outfile: pp + "worker.js",
  bundle: true,
  minify: true,
  format: "esm",
  platform: "browser",
  alias: { "onnxruntime-web": "onnxruntime-web/wasm" },
  external: ["fs", "path", "crypto"],
});
