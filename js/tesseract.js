// Tesseract.js entry point used by ocr.js.
// The web app loads it from a CDN with default worker options. The Chrome extension ships its own
// version of this file (extension/lib/tesseract.js) that points at bundled worker, core and language files.
export { default } from 'https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/tesseract.esm.min.js';

export const workerOptions = {};
