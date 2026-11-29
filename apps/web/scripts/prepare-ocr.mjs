import { copyFile, mkdir } from "node:fs/promises";

const output = new URL("../public/ocr-runtime/", import.meta.url);
await mkdir(output, { recursive: true });
const assets = [
  ["tesseract.js/dist/worker.min.js", "worker.min.js"],
  ["tesseract.js/dist/worker.min.js.LICENSE.txt", "worker.LICENSE.txt"],
  ["tesseract.js-core/tesseract-core-lstm.wasm.js", "tesseract-core-lstm.wasm.js"],
  ["tesseract.js-core/LICENSE", "core.LICENSE"],
];
await Promise.all(assets.map(([source, filename]) =>
  copyFile(new URL(`../node_modules/${source}`, import.meta.url), new URL(filename, output))
));
