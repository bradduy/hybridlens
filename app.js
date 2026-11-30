// HybridLens — hybrid inference demo
// Step A (on-device): image captioning with Transformers.js (ViT-GPT2), 100% in-browser.
// Step B (cloud): optional Gemini enhancement of the *text caption only*.
// Fallback: if the cloud step is unavailable (offline, no key, API error),
// the on-device result is the final answer — the hybrid pattern in action.

import { pipeline, env } from 'https://cdn.jsdelivr.net/npm/@xenova/transformers@2.17.2/dist/transformers.min.js';

env.allowLocalModels = false;

const els = {
  dropzone: document.getElementById('dropzone'),
  fileInput: document.getElementById('fileInput'),
  previewWrap: document.getElementById('previewWrap'),
  preview: document.getElementById('preview'),
  runBtn: document.getElementById('runBtn'),
  status: document.getElementById('status'),
  apiKey: document.getElementById('apiKey'),
  routeBadge: document.getElementById('routeBadge'),
  resultsCard: document.getElementById('resultsCard'),
  deviceCaption: document.getElementById('deviceCaption'),
  deviceMeta: document.getElementById('deviceMeta'),
  cloudBlock: document.getElementById('cloudBlock'),
  cloudText: document.getElementById('cloudText'),
  cloudAlt: document.getElementById('cloudAlt'),
  cloudTags: document.getElementById('cloudTags'),
  cloudMeta: document.getElementById('cloudMeta'),
  fallbackNote: document.getElementById('fallbackNote'),
};

let currentImageURL = null;   // object URL or remote URL of the selected image
let captionerPromise = null;  // lazy-loaded on-device pipeline

function setStatus(msg) { els.status.textContent = msg; }

function selectImage(url) {
  currentImageURL = url;
  els.preview.src = url;
  els.previewWrap.hidden = false;
  els.runBtn.disabled = false;
  els.resultsCard.hidden = true;
  els.routeBadge.hidden = true;
  setStatus('Image ready. Run the hybrid analysis when you are.');
}

// --- Image selection: file input, drag & drop, samples ---
els.fileInput.addEventListener('change', () => {
  const f = els.fileInput.files[0];
  if (f) selectImage(URL.createObjectURL(f));
});

['dragover', 'dragenter'].forEach(ev => els.dropzone.addEventListener(ev, e => {
  e.preventDefault(); els.dropzone.classList.add('dragover');
}));
['dragleave', 'drop'].forEach(ev => els.dropzone.addEventListener(ev, e => {
  e.preventDefault(); els.dropzone.classList.remove('dragover');
}));
els.dropzone.addEventListener('drop', e => {
  const f = e.dataTransfer.files[0];
  if (f && f.type.startsWith('image/')) selectImage(URL.createObjectURL(f));
});

document.querySelectorAll('[data-sample]').forEach(img => {
  img.addEventListener('click', () => selectImage(img.src));
});

// --- Step A: on-device captioning ---
async function captionOnDevice(imageURL) {
  if (!captionerPromise) {
    setStatus('Loading on-device model (first run downloads ~230 MB, then it is cached)…');
    captionerPromise = pipeline('image-to-text', 'Xenova/vit-gpt2-image-captioning');
  }
  const captioner = await captionerPromise;
  const t0 = performance.now();
  const out = await captioner(imageURL);
  const ms = Math.round(performance.now() - t0);
  return { caption: out[0].generated_text.trim(), ms };
}

// --- Step B: cloud enhancement with Gemini (text-only) ---
async function enhanceWithGemini(caption, apiKey) {
  const prompt = `An on-device vision model produced this short caption for an image: "${caption}".
Expand it into JSON with exactly these keys:
- "description": a rich 2-3 sentence description of the likely scene
- "alt_text": one concise accessibility alt text (max 125 characters)
- "tags": an array of 5-8 lowercase tags
Reply with JSON only, no markdown fences.`;
  const t0 = performance.now();
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
    }
  );
  if (!res.ok) throw new Error(`Gemini API returned ${res.status}`);
  const data = await res.json();
  const text = data.candidates[0].content.parts.map(p => p.text || '').join('');
  const parsed = JSON.parse(text.replace(/```json|```/g, '').trim());
  return { ...parsed, ms: Math.round(performance.now() - t0) };
}

// --- Hybrid orchestration with fallback ---
els.runBtn.addEventListener('click', async () => {
  if (!currentImageURL) return;
  els.runBtn.disabled = true;
  els.fallbackNote.hidden = true;
  els.cloudBlock.hidden = true;
  try {
    // Step A always runs first — private, offline-capable.
    setStatus('Running on-device inference in your browser…');
    const device = await captionOnDevice(currentImageURL);
    els.resultsCard.hidden = false;
    els.deviceCaption.textContent = device.caption;
    els.deviceMeta.textContent = `— on-device, ${device.ms} ms, image never left this device`;

    // Step B only if a key is present and we are online.
    const apiKey = els.apiKey.value.trim();
    if (apiKey && navigator.onLine) {
      setStatus('On-device done. Asking the cloud model to enhance the caption (text only)…');
      try {
        const cloud = await enhanceWithGemini(device.caption, apiKey);
        els.cloudBlock.hidden = false;
        els.cloudText.textContent = cloud.description;
        els.cloudAlt.textContent = cloud.alt_text;
        els.cloudTags.textContent = (cloud.tags || []).map(t => `#${t}`).join(' ');
        els.cloudMeta.textContent = `— Gemini 2.5 Flash, ${cloud.ms} ms`;
        els.routeBadge.textContent = 'ROUTE: HYBRID (DEVICE → CLOUD)';
        els.routeBadge.className = 'badge hybrid';
        setStatus('Done — hybrid route: on-device caption, cloud enhancement.');
      } catch (err) {
        // Hybrid fallback: cloud failed, on-device result stands.
        els.routeBadge.textContent = 'ROUTE: ON-DEVICE (CLOUD FALLBACK)';
        els.routeBadge.className = 'badge device';
        els.fallbackNote.hidden = false;
        els.fallbackNote.textContent = `Cloud enhancement failed (${err.message}). Fallback engaged: the on-device caption above is the final result.`;
        setStatus('Done — cloud unavailable, on-device fallback used.');
      }
    } else {
      els.routeBadge.textContent = 'ROUTE: ON-DEVICE ONLY';
      els.routeBadge.className = 'badge device';
      els.fallbackNote.hidden = false;
      els.fallbackNote.textContent = apiKey
        ? 'You appear to be offline — the on-device result is the final result. Hybrid fallback working as designed.'
        : 'No API key provided — running fully on-device. Add a Gemini API key above to see the cloud enhancement step.';
      setStatus('Done — on-device only.');
    }
    els.routeBadge.hidden = false;
  } catch (err) {
    setStatus(`On-device inference failed: ${err.message}`);
  } finally {
    els.runBtn.disabled = false;
  }
});
