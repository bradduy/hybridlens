// Firebase AI Logic — the two hybrid models ScreenGuard uses.
//
// scanModel  : InferenceMode.ONLY_ON_DEVICE  (Gemini Nano in Chrome)
//              Reads the OCR text and the user's plain-language privacy rules and
//              lists what must be hidden. Raw screenshot text must never leave the
//              device, so this model has NO cloud fallback by design: if Nano is not
//              available, ScreenGuard falls back to its local rule engine instead.
//
// askModel   : InferenceMode.PREFER_IN_CLOUD (Gemini in the cloud → Nano offline)
//              Answers the user's question about the *redacted* image. The cloud
//              gives the best answer; if the network or cloud fails, the SDK falls
//              back to Gemini Nano on the device.

import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.3.0/firebase-app.js';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'https://www.gstatic.com/firebasejs/13.3.0/firebase-app-check.js';
import {
  getAI, getGenerativeModel, GoogleAIBackend, InferenceMode, InferenceSource,
} from 'https://www.gstatic.com/firebasejs/13.3.0/firebase-ai.js';
import { firebaseConfig, appCheckConfig, cloudModel } from '../firebase-config.js';
import { CATEGORIES } from './detect.js';

export { InferenceSource };

export const configured = Boolean(firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId);
export const appCheckReady = Boolean(appCheckConfig.recaptchaSiteKey || appCheckConfig.debugToken);
export const CLOUD_MODEL = cloudModel;

const TEXT_ONLY = {
  expectedInputs: [{ type: 'text', languages: ['en'] }],
  expectedOutputs: [{ type: 'text', languages: ['en'] }],
};

const SCAN_SCHEMA = {
  type: 'object',
  properties: {
    items: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          text: { type: 'string' },
          category: { type: 'string', enum: Object.keys(CATEGORIES) },
        },
        required: ['text', 'category'],
      },
    },
  },
  required: ['items'],
};

let ai = null;
let scanModel = null;
let askModel = null;

// On-device-only model whose output is constrained to a JSON schema.
// Prompt options are fixed per model in the SDK, so each schema gets its own model.
function deviceModel(responseConstraint) {
  return getGenerativeModel(ai, {
    mode: InferenceMode.ONLY_ON_DEVICE,
    onDeviceParams: { createOptions: { ...TEXT_ONLY }, promptOptions: { responseConstraint } },
  });
}

export function init() {
  if (!configured) return false;
  if (appCheckConfig.debugToken) self.FIREBASE_APPCHECK_DEBUG_TOKEN = appCheckConfig.debugToken;
  const app = initializeApp(firebaseConfig);
  // With only a debug token configured, the provider key is never used for token exchange.
  initializeAppCheck(app, {
    provider: new ReCaptchaEnterpriseProvider(appCheckConfig.recaptchaSiteKey || 'debug-token-mode'),
    isTokenAutoRefreshEnabled: true,
  });
  ai = getAI(app, { backend: new GoogleAIBackend() });
  scanModel = deviceModel(SCAN_SCHEMA);
  askModel = getGenerativeModel(ai, {
    mode: InferenceMode.PREFER_IN_CLOUD,
    inCloudParams: { model: cloudModel },
  });
  return true;
}

// Chrome's own availability signal for Gemini Nano: 'available' | 'downloadable' |
// 'downloading' | 'unavailable' | 'unsupported' (no Prompt API in this browser).
export async function deviceStatus() {
  if (!('LanguageModel' in self)) return 'unsupported';
  try { return await self.LanguageModel.availability(TEXT_ONLY); } catch { return 'unavailable'; }
}

// Must run from a user gesture (button click) — Chrome may download the model.
export async function enableDeviceModel(onProgress) {
  if (!scanModel) throw new Error('Firebase is not configured');
  await scanModel.initializeDeviceModel(onProgress);
}

const ANSWER_RULES = `Rules for your answer:
- Go through the text line by line and check every line.
- Copy each item EXACTLY as it appears in the text, value only (not the label before it).
- Never list timestamps, UI labels or error messages unless explicitly asked.
- If nothing matches, return an empty list.`;

// Pass 1: personal data and secrets. Pass 2: the user's own plain-language rules.
// Two focused passes are far more reliable with a small on-device model than one broad pass.
function personalPrompt(numberedText) {
  return `You are ScreenGuard, a privacy filter running entirely on the user's device.
Below is text read (OCR) from a screenshot the user is about to share with a cloud AI.
List every item of these kinds:
- PERSON_NAME: the full name of ANY person (customers, coworkers, authors of messages)
- EMAIL, PHONE, ADDRESS (street addresses)
- ACCOUNT_NUMBER: bank, card or account numbers
- ID_NUMBER: government or personal ID numbers
- CREDENTIAL: usernames with passwords, passwords, PINs, API keys, tokens
- NETWORK: IP addresses, internal hostnames and internal URLs

${ANSWER_RULES}

Screenshot text:
${numberedText}`;
}

function classifyPrompt(text, cands, policy) {
  return `You are ScreenGuard, a privacy filter running entirely on the user's device.
A user is about to share a screenshot with a cloud AI. Here is its text (OCR):
"""
${text}
"""

Candidate items found in that text:
${cands.map((c, i) => `${i}: ${c.text}`).join('\n')}

Decide which candidates must be hidden. Hide a candidate if it is a person's name, or if the
user's privacy rules below say so. Keep visible: UI labels, product or service names, and words
that are part of error messages or code — unless the rules say otherwise.

User's privacy rules: """${policy || '(none)'}"""

Answer with the ids of the candidates to hide and a category for each
(PERSON_NAME, ADDRESS, ACCOUNT_NUMBER, NETWORK or OTHER).`;
}

const classifySchema = n => ({
  type: 'object',
  properties: {
    hide: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'integer', enum: [...Array(n).keys()] },
          category: { type: 'string', enum: ['PERSON_NAME', 'ADDRESS', 'ACCOUNT_NUMBER', 'NETWORK', 'OTHER'] },
        },
        required: ['id', 'category'],
      },
    },
  },
  required: ['hide'],
});

// Split the document into prompt-sized chunks of whole lines (Nano has a small context).
function chunks(lines, maxChars = 1400) {
  const out = [];
  let cur = [];
  let len = 0;
  lines.forEach((l, i) => {
    const row = `${i + 1}| ${l}`;
    if (len + row.length > maxChars && cur.length) { out.push(cur.join('\n')); cur = []; len = 0; }
    cur.push(row); len += row.length + 1;
  });
  if (cur.length) out.push(cur.join('\n'));
  return out;
}

function parseItems(text) {
  try {
    const json = JSON.parse(text.replace(/```json|```/g, '').trim());
    return Array.isArray(json.items) ? json.items : [];
  } catch {
    return [];
  }
}

async function runOnDevice(prompt, model = scanModel) {
  const result = await model.generateContent(prompt);
  if (result.response.inferenceSource !== InferenceSource.ON_DEVICE) {
    // Defensive: ONLY_ON_DEVICE should make this impossible.
    throw new Error('Scan did not run on the device — aborting.');
  }
  return result.response.text();
}

// Candidates are classified in small batches, each with only the lines around its
// candidates as context, so long screenshots are covered completely and stay within
// Nano's context window.
function candidateBatches(lines, cands, size = 20, maxChars = 1800) {
  const out = [];
  for (let i = 0; i < cands.length; i += size) {
    const batch = cands.slice(i, i + size);
    const keep = new Set();
    for (const c of batch) for (let k = c.line - 1; k <= c.line + 1; k++) if (lines[k] !== undefined) keep.add(k);
    let text = '';
    for (const k of [...keep].sort((a, b) => a - b)) {
      if (text.length + lines[k].length > maxChars) break;
      text += `${lines[k]}\n`;
    }
    out.push({ batch, text });
  }
  return out;
}

// Returns { items: [{ text, category }], failed } found by Gemini Nano on the device.
//   Pass 1 (per chunk): free extraction of personal data and secrets.
//   Pass 2 (per batch): classify candidate spans (names, companies, amounts…) against the
//           user's rules, with output constrained to the candidate ids.
// A failed step is counted and skipped, so one bad call doesn't discard the other results.
export async function scanOnDevice(lines, policy, cands, onStep) {
  const parts = chunks(lines);
  const batches = candidateBatches(lines, cands);
  const total = parts.length + batches.length;
  const items = [];
  let step = 0;
  let failed = 0;
  for (const part of parts) {
    onStep?.(++step, total);
    try { items.push(...parseItems(await runOnDevice(personalPrompt(part)))); } catch { failed++; }
  }
  for (const { batch, text } of batches) {
    onStep?.(++step, total);
    try {
      const raw = await runOnDevice(classifyPrompt(text, batch, policy), deviceModel(classifySchema(batch.length)));
      for (const h of JSON.parse(raw).hide || []) {
        if (batch[h.id]) items.push({ text: batch[h.id].text, category: h.category });
      }
    } catch { failed++; }
  }
  return {
    items: items.filter(it => it && typeof it.text === 'string' && it.text.trim()
      && CATEGORIES[it.category] !== undefined),
    failed,
    total,
  };
}

async function blobToBase64(blob) {
  const buf = new Uint8Array(await blob.arrayBuffer());
  let s = '';
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(s);
}

// Ask about the redacted image only. Returns { text, source, ms }.
export async function askAboutRedacted(blob, question) {
  const t0 = performance.now();
  const prompt = `${question}

Note: black rectangles in this screenshot are privacy redactions made on the user's device.
Do not guess what is under them; answer from what is visible.`;
  const result = await askModel.generateContent([
    prompt,
    { inlineData: { mimeType: blob.type, data: await blobToBase64(blob) } },
  ]);
  return {
    text: result.response.text(),
    source: result.response.inferenceSource,
    ms: Math.round(performance.now() - t0),
  };
}
