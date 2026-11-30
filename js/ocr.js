// Local OCR with Tesseract.js (WebAssembly). The image is processed in a Web Worker
// inside this tab; only the OCR engine and language data are downloaded (once, then cached).
import Tesseract from 'https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/tesseract.esm.min.js';

const { createWorker } = Tesseract;

let workerPromise = null;
let progressCb = null;

function getWorker() {
  workerPromise ??= createWorker(['eng', 'vie'], 1, {
    logger: m => progressCb?.(m),
  });
  return workerPromise;
}

// Screenshots often have small UI text; upscaling small images improves OCR a lot.
// Returns the Tesseract page with every bbox mapped back to original image pixels.
export async function recognize(source, width, height, onProgress) {
  progressCb = onProgress;
  const scale = Math.max(width, height) < 1600 ? 2 : 1;
  const canvas = new OffscreenCanvas(Math.round(width * scale), Math.round(height * scale));
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
  const blob = await canvas.convertToBlob({ type: 'image/png' });

  const worker = await getWorker();
  const { data } = await worker.recognize(blob, {}, { blocks: true, text: true });
  progressCb = null;

  if (scale !== 1) {
    const fix = b => { b.x0 /= scale; b.y0 /= scale; b.x1 /= scale; b.y1 /= scale; };
    for (const block of data.blocks || []) for (const p of block.paragraphs) for (const l of p.lines) {
      for (const w of l.words) fix(w.bbox);
    }
  }
  return data;
}
