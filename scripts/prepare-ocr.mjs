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
