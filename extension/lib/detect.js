// Turns OCR output into a searchable document and finds sensitive spans in it.
// Two detectors feed the same pipeline:
//   1. Deterministic rules (regex + checksums) — instant, always available.
//   2. On-device Gemini Nano (see ai.js) — contextual items rules can't catch
//      (names, street addresses, internal project names, free-form secrets).
// Every finding is mapped back to OCR word boxes, so only text that really
// exists in the image can be redacted (model hallucinations are dropped).

export const CATEGORIES = {
  EMAIL: 'Email',
  PHONE: 'Phone',
  PERSON_NAME: 'Name',
  ADDRESS: 'Address',
  ACCOUNT_NUMBER: 'Account / card',
  ID_NUMBER: 'ID number',
  CREDENTIAL: 'Password / key',
  NETWORK: 'IP / internal URL',
  OTHER: 'Other private',
};

// Build a flat document from Tesseract blocks: words keep their boxes and
// character offsets inside `text` (lines joined by "\n", words by " ").
export function buildDocument(page) {
  const words = [];
  const lineTexts = [];
  let text = '';
  let lineIdx = 0;
  for (const block of page.blocks || []) {
    for (const para of block.paragraphs || []) {
      for (const line of para.lines || []) {
        const lineWords = line.words.filter(w => w.text.trim());
        if (!lineWords.length) continue;
        if (text) text += '\n';
        const lineStart = text.length;
        lineWords.forEach((w, i) => {
          if (i) text += ' ';
          const start = text.length;
          text += w.text;
          words.push({ text: w.text, bbox: w.bbox, line: lineIdx, start, end: text.length });
        });
        lineTexts.push(text.slice(lineStart));
        lineIdx++;
      }
    }
  }
  return { text, words, lines: lineTexts };
}

// Word indices overlapping [start, end) in doc.text.
function wordsInRange(doc, start, end) {
  const out = [];
  doc.words.forEach((w, i) => { if (w.start < end && w.end > start) out.push(i); });
  return out;
}

function luhn(digits) {
  let sum = 0;
  for (let i = 0; i < digits.length; i++) {
    let d = +digits[digits.length - 1 - i];
    if (i % 2) { d *= 2; if (d > 9) d -= 9; }
    sum += d;
  }
  return sum % 10 === 0;
}

// Each rule: category, regex (global), optional validator, optional `group`
// (redact only that capture group, e.g. the value after "password:").
const RULES = [
  { cat: 'EMAIL', re: /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi },
  { cat: 'CREDENTIAL', re: /\bAKIA[0-9A-Z]{16}\b/g },
  { cat: 'CREDENTIAL', re: /\b(?:sk|pk|rk)[-_](?:live|test|proj)?[-_]?[A-Za-z0-9_-]{16,}/g },
  { cat: 'CREDENTIAL', re: /\bgh[pousr]_[A-Za-z0-9]{20,}\b/g },
  { cat: 'CREDENTIAL', re: /\bAIza[0-9A-Za-z_-]{30,}\b/g },
  { cat: 'CREDENTIAL', re: /\bxox[abprs]-[A-Za-z0-9-]{10,}/g },
  { cat: 'CREDENTIAL', re: /\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/g },
  { cat: 'CREDENTIAL', re: /\bBearer\s+([A-Za-z0-9._~+/-]{16,}=*)/g, group: 1 },
  // Chat message headers (Slack, Teams, Messenger…): "Firstname Lastname  10:45 AM" or "… - 14:32".
  { cat: 'PERSON_NAME', re: /(?<![\p{L}\p{N}])(\p{Lu}[\p{Ll}'’-]+(?: \p{Lu}[\p{Ll}'’-]+){1,2})[ \t]+(?:[-–—·•|][ \t]+)?\d{1,2}:\d{2}(?:[ \t]?[AaPp]\.?[Mm]\.?)?(?![\p{L}\p{N}])/gu, group: 1 },
  { cat: 'CREDENTIAL', re: /\b(?:password|passwd|pwd|passcode|pin|otp|secret|token|api[ _-]?key)\s*[:=]\s*(\S{3,})/gi, group: 1 },
  { cat: 'ID_NUMBER', re: /\b\d{3}-\d{2}-\d{4}\b/g },
  { cat: 'ACCOUNT_NUMBER', re: /\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]{4}){3,7}(?:[ ]?[A-Z0-9]{1,4})?\b/g },
  {
    cat: 'ACCOUNT_NUMBER', re: /\b(?:\d[ -]?){12,18}\d\b/g,
    valid: m => luhn(m.replace(/\D/g, '')),
  },
  { cat: 'ACCOUNT_NUMBER', re: /\b(?:account|acct|a\/c|iban|routing|sort code|stk|số tài khoản)\s*(?:no\.?|number|#)?\s*[:#]?\s*([0-9][0-9 -]{5,20}[0-9])/gi, group: 1 },
  {
    cat: 'PHONE', re: /(?:\+\d{1,3}[\s.-]?)?\(?\d{2,4}\)?[\s.-]?\d{3,4}[\s.-]?\d{3,4}\b/g,
    valid: m => { const n = m.replace(/\D/g, '').length; return n >= 9 && n <= 15 && !/^\d{4}-\d{2}-\d{2}/.test(m); },
  },
  { cat: 'NETWORK', re: /\b(?:\d{1,3}\.){3}\d{1,3}\b/g },
  { cat: 'NETWORK', re: /\b[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:internal|corp|local|lan|intra)\b\S*/gi },
];

export function detectWithRules(doc) {
  const findings = [];
  for (const rule of RULES) {
    rule.re.lastIndex = 0;
    let m;
    while ((m = rule.re.exec(doc.text))) {
      const value = rule.group ? m[rule.group] : m[0];
      if (!value || (rule.valid && !rule.valid(value))) continue;
      const start = m.index + (rule.group ? m[0].indexOf(value) : 0);
      const idx = wordsInRange(doc, start, start + value.length);
      if (idx.length) findings.push({ category: rule.cat, text: value, words: idx, source: 'rule' });
    }
  }
  return findings;
}

// Locate a model-reported string in the OCR document. Tries an exact
// (case/space-insensitive) match first, then a punctuation-insensitive one.
const norms = [
  s => s.toLowerCase().replace(/\s+/g, ' '),
  s => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim(),
];

export function locate(doc, target) {
  for (const norm of norms) {
    // Normalise word by word so we can map positions back to word indices.
    let flat = '';
    const owner = []; // owner[charIndex] = word index
    doc.words.forEach((w, i) => {
      const t = norm(w.text);
      if (!t) return;
      if (flat) { flat += ' '; owner.push(-1); }
      for (const ch of t) { flat += ch; owner.push(i); }
    });
    const needle = norm(target);
    if (needle.length < 2) continue;
    const hits = [];
    let from = 0, at;
    while ((at = flat.indexOf(needle, from)) !== -1) {
      const idx = new Set();
      for (let k = at; k < at + needle.length; k++) if (owner[k] >= 0) idx.add(owner[k]);
      hits.push([...idx]);
      from = at + needle.length;
    }
    if (hits.length) return hits;
  }
  return [];
}

// Candidate spans for the on-device classifier: capitalised word sequences (names,
// companies, codenames) and money amounts. A small model is far more reliable at
// choosing from a list than at free-form extraction, and can only pick real text.
const CANDIDATE_RES = [
  /\b\p{Lu}[\p{Ll}'’-]+(?: \p{Lu}[\p{Ll}'’-]+){1,3}\b/gu,
  /(?:[$€£¥₫]\s?\d[\d,.]*(?:\s?(?:k|m|bn|million|billion))?|\b\d[\d,.]*\s?(?:USD|EUR|VND|đ|dollars)\b)/giu,
];
export function candidates(doc, max = 400) {
  const seen = new Map();
  for (const re of CANDIDATE_RES) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(doc.text)) && seen.size < max) {
      if (m[0].includes('\n')) continue;
      const words = wordsInRange(doc, m.index, m.index + m[0].length);
      if (words.length && !seen.has(m[0])) seen.set(m[0], words);
    }
  }
  return [...seen].map(([text, words]) => ({ text, words, line: doc.words[words[0]].line }));
}

// Small models over-flag timestamps and dates; they are not private on their own.
const HARMLESS = [
  /^\d{1,2}:\d{2}(?::\d{2})?\s*(?:[AP]\.?M\.?)?$/i,
  /^\d{4}-\d{2}-\d{2}$/,
  /^\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}$/,
  /^(?:yesterday|today|now)$/i,
];
export const isHarmless = text => HARMLESS.some(re => re.test(text.trim()));

// Merge findings that cover the same words; rules win ties on category.
export function mergeFindings(list) {
  const byKey = new Map();
  for (const f of list) {
    const key = [...f.words].sort((a, b) => a - b).join(',');
    const prev = byKey.get(key);
    if (!prev) byKey.set(key, { ...f, sources: new Set([f.source]) });
    else prev.sources.add(f.source);
  }
  // Fold findings fully contained in a larger one into it.
  const kept = [];
  const bySize = [...byKey.values()].sort((a, b) => b.words.length - a.words.length);
  for (const f of bySize) {
    const parent = kept.find(g => f.words.every(w => g.words.includes(w)));
    if (parent) f.sources.forEach(s => parent.sources.add(s));
    else kept.push(f);
  }
  return kept.sort((a, b) => a.words[0] - b.words[0]);
}

// One rectangle per OCR line covered by the finding, padded so glyph edges
// never peek out from under the redaction.
export function boxesFor(doc, finding, pad = 3) {
  const perLine = new Map();
  for (const i of finding.words) {
    const w = doc.words[i];
    const b = perLine.get(w.line);
    if (!b) perLine.set(w.line, { ...w.bbox });
    else {
      b.x0 = Math.min(b.x0, w.bbox.x0); b.y0 = Math.min(b.y0, w.bbox.y0);
      b.x1 = Math.max(b.x1, w.bbox.x1); b.y1 = Math.max(b.y1, w.bbox.y1);
    }
  }
  return [...perLine.values()].map(b => ({ x: b.x0 - pad, y: b.y0 - pad, w: b.x1 - b.x0 + 2 * pad, h: b.y1 - b.y0 + 2 * pad }));
}
