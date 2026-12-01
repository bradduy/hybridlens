// Extension version of js/tesseract.js: the OCR worker, WebAssembly core and language data are all
// bundled, so OCR works offline and downloads nothing.
export { default } from '../vendor/tesseract/tesseract.esm.min.js';

const bundled = path => new URL(`../vendor/${path}`, import.meta.url).href;

export const workerOptions = {
  workerPath: bundled('tesseract/worker.min.js'),
  corePath: bundled('tesseract/tesseract-core-simd-lstm.wasm.js'),
  langPath: bundled('lang'),
  workerBlobURL: false,   // extension pages may not start workers from blob: URLs
  cacheMethod: 'none',    // the language files are already local
};
