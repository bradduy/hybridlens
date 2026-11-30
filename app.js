// ScreenGuard — UI orchestration.
// Pipeline: screenshot → local OCR → on-device detection (rules + Gemini Nano with the
// user's plain-language policy) → user review → redacted export → hybrid "ask" with a
// privacy receipt. The original image and its OCR text never leave this tab.

import * as AI from './js/ai.js';
import { buildDocument, detectWithRules, locate, mergeFindings, boxesFor, isHarmless, candidates, CATEGORIES } from './js/detect.js';
import { recognize } from './js/ocr.js';
import { drawSample, SAMPLE_QUESTION } from './js/sample.js';

const $ = id => document.getElementById(id);

const state = {
  source: null,        // ImageBitmap or canvas holding the original screenshot
  width: 0, height: 0,
  doc: null,           // OCR document (words + boxes)
  findings: [],        // { category, text, words, sources:Set, enabled, boxes }
  manual: [],          // { x, y, w, h, enabled }
  deviceAI: 'unsupported',
};

// ---------- Status chips ----------
const firebaseReady = AI.init();

function setChip(el, text, kind) { el.textContent = text; el.className = `chip ${kind || ''}`; }

async function refreshDeviceChip() {
  state.deviceAI = await AI.deviceStatus();
  const chip = $('chipDevice');
  const btn = $('enableDevice');
  btn.hidden = true;
  switch (state.deviceAI) {
    case 'available': setChip(chip, 'On-device AI: Gemini Nano ready', 'ok'); break;
    case 'downloadable':
    case 'downloading':
      setChip(chip, 'On-device AI: Gemini Nano not downloaded yet', 'warn');
      btn.hidden = !firebaseReady; break;
    default:
      setChip(chip, 'On-device AI: not available here — using the local rule engine', 'warn');
  }
}

function initChips() {
  if (!firebaseReady) {
    setChip($('chipFirebase'), 'Firebase AI Logic: not configured', 'bad');
    $('setupNote').hidden = false;
    $('setupNote').textContent = 'Add your Firebase project to firebase-config.js to enable Gemini Nano scanning and the cloud step (see README). Local OCR + rule-based redaction still work.';
  } else if (!AI.appCheckReady) {
    setChip($('chipFirebase'), 'Firebase AI Logic: App Check not configured', 'warn');
  } else {
    setChip($('chipFirebase'), `Firebase AI Logic: ready (cloud: ${AI.CLOUD_MODEL})`, 'ok');
  }
  refreshDeviceChip();
}
initChips();

$('enableDevice').addEventListener('click', async () => {
  const btn = $('enableDevice');
  btn.disabled = true;
  try {
    await AI.enableDeviceModel(p => setChip($('chipDevice'), `On-device AI: downloading Gemini Nano ${Math.round(p * 100)}%`, 'warn'));
  } catch (e) {
    setChip($('chipDevice'), `On-device AI: download failed (${e.message})`, 'bad');
  }
  btn.disabled = false;
  refreshDeviceChip();
});

// ---------- Theme ----------
$('themeBtn').addEventListener('click', () => {
  const root = document.documentElement;
  const dark = root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
  root.dataset.theme = dark ? 'light' : 'dark';
  try { localStorage.setItem('sg-theme', root.dataset.theme); } catch {}
});

// ---------- Step 1: input ----------
async function loadImage(source) {
  let bmp = source;
  if (source instanceof Blob) bmp = await createImageBitmap(source);
  // Cap very large images; everything downstream works in these pixel coordinates.
  const maxSide = 3000;
  const k = Math.min(1, maxSide / Math.max(bmp.width, bmp.height));
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  Object.assign(state, { source: c, width: c.width, height: c.height, doc: null, findings: [], manual: [] });
  $('workspace').hidden = false;
  $('stepReview').hidden = true;
  $('stepAsk').hidden = true;
  $('answerWrap').hidden = true;
  $('routeBadge').hidden = true;
  $('askStatus').textContent = '';
  $('findings').innerHTML = '';
  $('scanStatus').textContent = 'Ready to scan. Nothing has been sent anywhere.';
  draw();
  $('workspace').scrollIntoView({ behavior: 'smooth', block: 'start' });
}

$('fileInput').addEventListener('change', e => e.target.files[0] && loadImage(e.target.files[0]));
$('sampleBtn').addEventListener('click', () => {
  loadImage(drawSample());
  $('question').value = SAMPLE_QUESTION;
});
const dz = $('dropzone');
['dragover', 'dragenter'].forEach(t => dz.addEventListener(t, e => { e.preventDefault(); dz.classList.add('over'); }));
['dragleave', 'drop'].forEach(t => dz.addEventListener(t, e => { e.preventDefault(); dz.classList.remove('over'); }));
dz.addEventListener('drop', e => {
  const f = [...e.dataTransfer.files].find(f => f.type.startsWith('image/'));
  if (f) loadImage(f);
});
document.addEventListener('paste', e => {
  if (e.target.closest?.('textarea, input')) return;
  const item = [...(e.clipboardData?.items || [])].find(i => i.type.startsWith('image/'));
  if (item) { e.preventDefault(); loadImage(item.getAsFile()); }
});

// ---------- Step 2: on-device scan ----------
document.querySelectorAll('#policyPresets .chip-btn').forEach(b => b.addEventListener('click', () => {
  const p = $('policy');
  p.value = `${p.value.trim()} ${b.dataset.rule}`.trim();
}));

$('scanBtn').addEventListener('click', async () => {
  const btn = $('scanBtn');
  const status = $('scanStatus');
  btn.disabled = true;
  $('stage').classList.add('busy');
  const t0 = performance.now();
  try {
    status.textContent = 'Reading text on this device (OCR)…';
    const page = await recognize(state.source, state.width, state.height, m => {
      if (m.status === 'recognizing text') status.textContent = `Reading text on this device (OCR) ${Math.round(m.progress * 100)}%`;
      else if (m.status) status.textContent = `OCR: ${m.status}…`;
    });
    const doc = buildDocument(page);
    state.doc = doc;

    let found = detectWithRules(doc);
    let aiNote = '';
    await refreshDeviceChip();
    if (firebaseReady && state.deviceAI === 'available') {
      try {
        // Candidates already covered by a rule don't need the model's opinion.
        const ruled = new Set(found.flatMap(f => f.words));
        const cands = candidates(doc).filter(c => !c.words.every(w => ruled.has(w)));
        const { items, failed, total } = await AI.scanOnDevice(doc.lines, $('policy').value.trim(), cands,
          (i, n) => { status.textContent = `Gemini Nano is checking the text on this device (step ${i}/${n})…`; });
        if (failed === total) throw new Error('every on-device step failed');
        let matched = 0;
        for (const it of items) {
          if (isHarmless(it.text)) continue;
          for (const words of locate(doc, it.text)) {
            found.push({ category: it.category, text: it.text, words, source: 'ai' });
            matched++;
          }
        }
        aiNote = ` Gemini Nano (on-device) flagged ${matched}.`
          + (failed ? ` ${failed} of ${total} on-device steps failed, so check the list carefully.` : '');
      } catch (e) {
        aiNote = ` Gemini Nano scan failed (${e.message}); used the rule engine only.`;
      }
    } else {
      aiNote = ' Gemini Nano is not available here, so your plain-language rules were not applied (rule engine only).';
    }

    state.findings = mergeFindings(found).map(f => ({ ...f, enabled: true, boxes: boxesFor(doc, f) }));
    const secs = ((performance.now() - t0) / 1000).toFixed(1);
    status.textContent = `Found ${state.findings.length} item(s) to hide in ${secs}s.${aiNote} Nothing left this device.`;
    $('stepReview').hidden = false;
    $('stepAsk').hidden = false;
    renderFindings();
    draw();
    $('stepReview').scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  } catch (e) {
    status.textContent = `Scan failed: ${e.message}`;
  } finally {
    btn.disabled = false;
    $('stage').classList.remove('busy');
  }
});

// ---------- Step 3: review editor ----------
const canvas = $('editor');
const ctx = canvas.getContext('2d');

function activeBoxes() {
  const out = [];
  for (const f of state.findings) if (f.enabled) out.push(...f.boxes);
  for (const m of state.manual) if (m.enabled) out.push(m);
  return out;
}

function draw(dragBox) {
  if (!state.source) return;
  canvas.width = state.width; canvas.height = state.height;
  ctx.drawImage(state.source, 0, 0);
  const cloudView = $('cloudView').checked;
  const lw = Math.max(2, state.width / 600);
  const paint = (b, on) => {
    if (cloudView) { if (on) { ctx.fillStyle = '#000'; ctx.fillRect(b.x, b.y, b.w, b.h); } return; }
    ctx.lineWidth = lw;
    if (on) {
      ctx.fillStyle = 'rgba(220, 38, 38, 0.38)'; ctx.fillRect(b.x, b.y, b.w, b.h);
      ctx.setLineDash([]); ctx.strokeStyle = '#dc2626';
    } else {
      ctx.setLineDash([6, 4]); ctx.strokeStyle = '#6b7280';
    }
    ctx.strokeRect(b.x, b.y, b.w, b.h);
  };
  for (const f of state.findings) f.boxes.forEach(b => paint(b, f.enabled));
  for (const m of state.manual) paint(m, m.enabled);
  if (dragBox) { ctx.setLineDash([4, 3]); ctx.strokeStyle = '#2563eb'; ctx.lineWidth = lw; ctx.strokeRect(dragBox.x, dragBox.y, dragBox.w, dragBox.h); }
  ctx.setLineDash([]);
}

function renderFindings() {
  const ul = $('findings');
  ul.innerHTML = '';
  state.findings.forEach((f, i) => {
    const li = document.createElement('li');
    const src = [...f.sources].map(s => s === 'ai' ? '<span class="src ai">Gemini Nano</span>' : '<span class="src rule">Rule</span>').join('');
    li.innerHTML = `<label><input type="checkbox" ${f.enabled ? 'checked' : ''} data-i="${i}">
      <span class="cat">${CATEGORIES[f.category] || f.category}</span>
      <span class="val"></span><span class="srcs">${src}</span></label>`;
    li.querySelector('.val').textContent = f.text;
    ul.appendChild(li);
  });
  state.manual.forEach((m, i) => {
    const li = document.createElement('li');
    li.innerHTML = `<label><input type="checkbox" ${m.enabled ? 'checked' : ''} data-m="${i}">
      <span class="cat">Manual</span><span class="val">Area you drew</span><span class="srcs"><span class="src rule">You</span></span></label>`;
    ul.appendChild(li);
  });
  if (!ul.children.length) ul.innerHTML = '<li class="hint">Nothing detected. Drag across the image to hide areas yourself.</li>';
  const on = state.findings.filter(f => f.enabled).length + state.manual.filter(m => m.enabled).length;
  const total = state.findings.length + state.manual.length;
  $('findingsCount').textContent = total ? `${on} of ${total} hidden` : '';
}

$('findings').addEventListener('change', e => {
  const t = e.target;
  if (t.dataset.i !== undefined) state.findings[+t.dataset.i].enabled = t.checked;
  if (t.dataset.m !== undefined) state.manual[+t.dataset.m].enabled = t.checked;
  renderFindings();
  draw();
});
$('cloudView').addEventListener('change', () => draw());

function toImageXY(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) * (canvas.width / r.width), y: (e.clientY - r.top) * (canvas.height / r.height) };
}
const hit = (b, p) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;

let drag = null;
canvas.addEventListener('pointerdown', e => {
  if (!state.source) return;
  canvas.setPointerCapture(e.pointerId);
  drag = { start: toImageXY(e), box: null };
});
canvas.addEventListener('pointermove', e => {
  if (!drag) return;
  const p = toImageXY(e);
  const s = drag.start;
  drag.box = { x: Math.min(s.x, p.x), y: Math.min(s.y, p.y), w: Math.abs(p.x - s.x), h: Math.abs(p.y - s.y) };
  draw(drag.box);
});
canvas.addEventListener('pointerup', e => {
  if (!drag) return;
  const { box, start } = drag;
  drag = null;
  if (box && box.w > 6 && box.h > 6) {
    state.manual.push({ ...box, enabled: true });
  } else {
    // A click: toggle whatever box is under the pointer.
    const f = state.findings.find(f => f.boxes.some(b => hit(b, start)));
    const m = state.manual.find(m => hit(m, start));
    if (f) f.enabled = !f.enabled; else if (m) m.enabled = !m.enabled;
  }
  renderFindings();
  draw();
});

// ---------- Redacted export ----------
async function redactedBlob() {
  const c = new OffscreenCanvas(state.width, state.height);
  const g = c.getContext('2d');
  g.drawImage(state.source, 0, 0);
  g.fillStyle = '#000';
  for (const b of activeBoxes()) g.fillRect(b.x, b.y, b.w, b.h);
  // Re-encoding through a canvas also drops all metadata (EXIF, GPS, etc.).
  return c.convertToBlob({ type: 'image/png' });
}

$('copyBtn').addEventListener('click', async () => {
  try {
    await navigator.clipboard.write([new ClipboardItem({ 'image/png': redactedBlob() })]);
    $('copyStatus').textContent = 'Redacted image copied — paste it into any AI tool.';
  } catch (e) {
    $('copyStatus').textContent = `Copy failed: ${e.message}`;
  }
});
$('downloadBtn').addEventListener('click', async () => {
  const url = URL.createObjectURL(await redactedBlob());
  const a = Object.assign(document.createElement('a'), { href: url, download: 'screenguard-redacted.png' });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
});

// ---------- Step 4: hybrid ask + privacy receipt ----------
document.querySelectorAll('#questionPresets .chip-btn').forEach(b =>
  b.addEventListener('click', () => { $('question').value = b.textContent; }));

const escapeHTML = s => s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// Tiny, safe Markdown subset for the answer (escape first, then format).
function renderMarkdown(md) {
  const lines = escapeHTML(md).split('\n');
  let html = '';
  let inList = false;
  for (const raw of lines) {
    let l = raw.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>').replace(/`([^`]+)`/g, '<code>$1</code>');
    const li = l.match(/^\s*(?:[-*]|\d+\.)\s+(.*)/);
    if (li) { if (!inList) { html += '<ul>'; inList = true; } html += `<li>${li[1]}</li>`; continue; }
    if (inList) { html += '</ul>'; inList = false; }
    const h = l.match(/^#{1,4}\s+(.*)/);
    if (h) html += `<h4>${h[1]}</h4>`;
    else if (l.trim()) html += `<p>${l}</p>`;
  }
  return html + (inList ? '</ul>' : '');
}

async function sha256(blob) {
  const d = await crypto.subtle.digest('SHA-256', await blob.arrayBuffer());
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
}

$('askBtn').addEventListener('click', async () => {
  const q = $('question').value.trim();
  if (!q) { $('askStatus').textContent = 'Type a question first.'; return; }
  if (!firebaseReady) { $('askStatus').textContent = 'Configure Firebase (firebase-config.js) to use this step.'; return; }
  const btn = $('askBtn');
  btn.disabled = true;
  $('stepAsk').classList.add('busy');
  $('routeBadge').hidden = true;
  $('askStatus').textContent = navigator.onLine ? 'Sending the redacted image…' : 'Offline — trying Gemini Nano on this device…';
  try {
    const blob = await redactedBlob();
    const [res, hash] = await Promise.all([AI.askAboutRedacted(blob, q), sha256(blob)]);
    const onDevice = res.source === AI.InferenceSource.ON_DEVICE;
    const badge = $('routeBadge');
    badge.hidden = false;
    badge.textContent = onDevice ? 'ANSWERED ON-DEVICE (cloud fallback)' : `ANSWERED IN CLOUD · ${AI.CLOUD_MODEL}`;
    badge.className = `badge ${onDevice ? 'device' : 'cloud'}`;
    $('askStatus').textContent = `${res.ms} ms`;
    $('answer').innerHTML = renderMarkdown(res.text);

    const counts = {};
    state.findings.filter(f => f.enabled).forEach(f => { counts[CATEGORIES[f.category]] = (counts[CATEGORIES[f.category]] || 0) + 1; });
    const manual = state.manual.filter(m => m.enabled).length;
    if (manual) counts['Manual areas'] = manual;
    const hidden = Object.entries(counts).map(([k, v]) => `${v}× ${k}`).join(', ') || 'nothing';
    $('receipt').innerHTML = `<h4>Privacy receipt</h4><dl>
      <dt>Answered by</dt><dd>${onDevice ? 'Gemini Nano on this device (fallback: the cloud was unreachable or refused the request)' : `Gemini in the cloud (${escapeHTML(AI.CLOUD_MODEL)}) via Firebase AI Logic`}</dd>
      <dt>${onDevice ? 'Offered to the cloud' : 'Sent to the cloud'}</dt><dd>Only the redacted PNG ${state.width}×${state.height}, ${(blob.size / 1024).toFixed(0)} KB, metadata stripped + your question</dd>
      <dt>SHA-256</dt><dd><code>${hash.slice(0, 32)}…</code></dd>
      <dt>Hidden</dt><dd>${escapeHTML(hidden)}</dd>
      <dt>Never left this device</dt><dd>The original screenshot, its OCR text, and the detection results</dd>
    </dl>`;
    $('answerWrap').hidden = false;
  } catch (e) {
    $('askStatus').textContent = `Request failed: ${e.message}`;
  } finally {
    btn.disabled = false;
    $('stepAsk').classList.remove('busy');
  }
});
