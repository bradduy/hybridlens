// The detection pipeline shared by the app and the benchmark (bench/):
// OCR text → deterministic rules → (optionally) Gemini Nano on the device → merged findings.

import { buildDocument, detectWithRules, locate, mergeFindings, boxesFor, isHarmless, candidates } from './detect.js';
import { recognize } from './ocr.js';
import * as AI from './ai.js';

// Read the text of an image on this device. Returns the OCR document (words + boxes).
export async function readText(source, width, height, onProgress) {
  return buildDocument(await recognize(source, width, height, onProgress));
}

// Find what to hide in an OCR document.
//   useNano: also ask Gemini Nano (on-device) to apply the user's plain-language policy.
// Returns { findings, nano } where nano is null (not used) or
//   { matched, failed, total } on success, or { error } if the on-device scan failed.
// A failed on-device scan never throws: the rule findings are still returned.
export async function detectPrivate(doc, policy, { useNano = false, onStep } = {}) {
  const found = detectWithRules(doc);
  let nano = null;
  if (useNano) {
    try {
      // Candidates already covered by a rule don't need the model's opinion.
      const ruled = new Set(found.flatMap(f => f.words));
      const cands = candidates(doc).filter(c => !c.words.every(w => ruled.has(w)));
      const { items, failed, total } = await AI.scanOnDevice(doc.lines, policy, cands, onStep);
      if (total && failed === total) throw new Error('every on-device step failed');
      let matched = 0;
      for (const it of items) {
        if (isHarmless(it.text)) continue;
        for (const words of locate(doc, it.text)) {
          found.push({ category: it.category, text: it.text, words, source: 'ai' });
          matched++;
        }
      }
      nano = { matched, failed, total };
    } catch (e) {
      nano = { error: e.message };
    }
  }
  const findings = mergeFindings(found).map(f => ({ ...f, boxes: boxesFor(doc, f) }));
  return { findings, nano };
}
