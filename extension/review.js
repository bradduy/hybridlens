// ScreenGuard review window.
// Guard mode (opened by the content script): fetch the held-back screenshot(s) from the tab, scan them
// on this device, let the user review, then paste the redacted copy into the page.
// Tool mode (opened from the popup): paste/drop/choose a screenshot, then copy or download the redacted copy.
// Uses the same detection pipeline as the web app (lib/scan.js): local OCR → rules → Gemini Nano.

import * as AI from './lib/ai.js';
import { CATEGORIES } from './lib/detect.js';
import { readText, detectPrivate } from './lib/scan.js';

const $ = id => document.getElementById(id);
const params = new URLSearchParams(location.search);
const ext = globalThis.chrome?.runtime?.id ? chrome : null;
const guard = Boolean(ext && params.get('tab') && params.get('id'));
const tabId = Number(params.get('tab'));
const winId = Number(params.get('win'));
const reqId = params.get('id');
const site = params.get('site') || 'the site';

const images = [];   // { name, source, width, height, doc, findings, manual, busy, scanned, status }
let current = 0;
let device = 'unsupported';
const firebaseReady = AI.init();

// ---------- Settings (chrome.storage in the extension, localStorage when opened as a plain page) ----------
const store = {
  async get(key, fallback) {
    if (ext) return (await chrome.storage.local.get({ [key]: fallback }))[key];
    try { return localStorage.getItem(`sg-${key}`) ?? fallback; } catch { return fallback; }
  },
  set(key, value) {
    if (ext) return chrome.storage.local.set({ [key]: value });
    try { localStorage.setItem(`sg-${key}`, value); } catch {}
  },
};
const policy = () => $('policy').value.trim();
store.get('policy', '').then(v => { $('policy').value = v; });
let saveTimer;
$('policy').addEventListener('input', () => { clearTimeout(saveTimer); saveTimer = setTimeout(() => store.set('policy', policy()), 300); });

// ---------- Gemini Nano status ----------
function setChip(text, kind) { const c = $('chipDevice'); c.textContent = text; c.className = `chip ${kind || ''}`; }

async function refreshDevice() {
  device = await AI.deviceStatus();
  $('enableDevice').hidden = true;
  if (!firebaseReady) setChip('Rules only: Firebase not configured', 'warn');
  else if (device === 'available') setChip('Gemini Nano ready on this device', 'ok');
  else if (device === 'downloadable' || device === 'downloading') {
    setChip('Gemini Nano not downloaded yet: rules only', 'warn');
    $('enableDevice').hidden = false;
  } else setChip('Gemini Nano unavailable: rules only', 'warn');
}

$('enableDevice').addEventListener('click', async () => {
  $('enableDevice').disabled = true;
  try {
    await AI.enableDeviceModel(p => setChip(`Downloading Gemini Nano ${Math.round(p * 100)}%`, 'warn'));
  } catch (e) {
    setChip(`Download failed: ${e.message}`, 'bad');
  }
  $('enableDevice').disabled = false;
  await refreshDevice();
  const img = images[current];
  if (img?.scanned && device === 'available') scan(img, { reuseText: true });
});

// ---------- Loading images ----------
async function toImage(blob, name) {
  const bmp = await createImageBitmap(blob);
  const k = Math.min(1, 3000 / Math.max(bmp.width, bmp.height));   // same cap as the web app
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
  c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height);
  return { name, source: c, width: c.width, height: c.height, doc: null, findings: [], manual: [], busy: false, scanned: false, status: '' };
}

async function scanAll() {
  for (const img of images) await scan(img);
}

async function scan(img, { reuseText = false } = {}) {
  img.busy = true; img.scanned = false;
  refresh();
  const t0 = performance.now();
  const say = text => { img.status = text; if (images[current] === img) $('status').textContent = text; };
  try {
    if (!reuseText || !img.doc) {
      say('Reading the text on this device…');
      img.doc = await readText(img.source, img.width, img.height, m => {
        if (m.status === 'recognizing text') say(`Reading the text on this device… ${Math.round(m.progress * 100)}%`);
      });
    }
    await refreshDevice();
    const useNano = firebaseReady && device === 'available';
    const { findings, nano } = await detectPrivate(img.doc, policy(), {
      useNano,
      onStep: (i, n) => say(`Gemini Nano is checking the text on this device (step ${i} of ${n})…`),
    });
    img.findings = findings.map(f => ({ ...f, enabled: true }));
    let note = '';
    if (!nano) note = ' Gemini Nano is not available, so only the built-in rules ran: check names and addresses yourself.';
    else if (nano.error) note = ` Gemini Nano failed (${nano.error}); only the built-in rules ran.`;
    else if (nano.failed) note = ` ${nano.failed} of ${nano.total} Gemini Nano steps failed: check the list carefully.`;
    const secs = ((performance.now() - t0) / 1000).toFixed(1);
    say(`Found ${img.findings.length} item${img.findings.length === 1 ? '' : 's'} to hide in ${secs} s.${note}`);
  } catch (e) {
    say(`Scan failed: ${e.message}. Drag across the image to hide areas yourself.`);
  }
  img.busy = false; img.scanned = true;
  refresh();
}

// ---------- Rendering ----------
const canvas = $('editor');
const ctx = canvas.getContext('2d');

function draw(dragBox) {
  const img = images[current];
  if (!img) return;
  canvas.width = img.width; canvas.height = img.height;
  ctx.drawImage(img.source, 0, 0);
  const preview = $('preview').checked;
  const lw = Math.max(2, img.width / 600);
  const paint = (b, on) => {
    if (preview) { if (on) { ctx.fillStyle = '#000'; ctx.fillRect(b.x, b.y, b.w, b.h); } return; }
    ctx.lineWidth = lw;
    if (on) { ctx.fillStyle = 'rgba(220, 38, 38, .38)'; ctx.fillRect(b.x, b.y, b.w, b.h); ctx.setLineDash([]); ctx.strokeStyle = '#dc2626'; }
    else { ctx.setLineDash([6, 4]); ctx.strokeStyle = '#6b7280'; }
    ctx.strokeRect(b.x, b.y, b.w, b.h);
  };
  for (const f of img.findings) f.boxes.forEach(b => paint(b, f.enabled));
  for (const m of img.manual) paint(m, m.enabled);
  if (dragBox) { ctx.setLineDash([4, 3]); ctx.strokeStyle = '#2563eb'; ctx.lineWidth = lw; ctx.strokeRect(dragBox.x, dragBox.y, dragBox.w, dragBox.h); }
  ctx.setLineDash([]);
}

const hiddenIn = img => img.findings.filter(f => f.enabled).length + img.manual.filter(m => m.enabled).length;

function renderFindings() {
  const img = images[current];
  const ul = $('findings');
  ul.innerHTML = '';
  if (!img) return;
  img.findings.forEach((f, i) => {
    const li = document.createElement('li');
    const src = [...f.sources].map(s => (s === 'ai' ? '<span class="src ai">Gemini Nano</span>' : '<span class="src">Rule</span>')).join('');
    li.innerHTML = `<label><input type="checkbox" data-i="${i}" ${f.enabled ? 'checked' : ''}>
      <span class="cat"></span><span class="val"></span><span class="srcs">${src}</span></label>`;
    li.querySelector('.cat').textContent = CATEGORIES[f.category] || f.category;
    li.querySelector('.val').textContent = f.text;
    ul.appendChild(li);
  });
  img.manual.forEach((m, i) => {
    const li = document.createElement('li');
    li.innerHTML = `<label><input type="checkbox" data-m="${i}" ${m.enabled ? 'checked' : ''}>
      <span class="cat">Area you drew</span><span class="val">${Math.round(m.w)}×${Math.round(m.h)} px</span><span class="srcs"><span class="src">You</span></span></label>`;
    ul.appendChild(li);
  });
  if (!ul.children.length && img.scanned) {
    ul.innerHTML = '<li class="hint-row">Nothing private found. Drag across the image to hide anything yourself.</li>';
  }
  const total = img.findings.length + img.manual.length;
  $('count').textContent = total ? `${hiddenIn(img)} of ${total} hidden` : '';
}

function renderThumbs() {
  const box = $('thumbs');
  box.hidden = images.length < 2;
  if (box.hidden) return;
  box.innerHTML = '';
  images.forEach((img, i) => {
    const b = document.createElement('button');
    img.thumb ??= (() => {
      const c = document.createElement('canvas');
      const k = 128 / img.width;
      c.width = 128; c.height = Math.max(1, Math.round(img.height * k));
      c.getContext('2d').drawImage(img.source, 0, 0, c.width, c.height);
      return c.toDataURL('image/jpeg', 0.7);
    })();
    b.style.backgroundImage = `url(${img.thumb})`;
    b.setAttribute('aria-label', `Screenshot ${i + 1} of ${images.length}`);
    b.setAttribute('aria-current', String(i === current));
    b.innerHTML = `<span>${img.busy || !img.scanned ? '…' : hiddenIn(img)}</span>`;
    b.addEventListener('click', () => { current = i; refresh(); });
    box.appendChild(b);
  });
}

function refresh() {
  const img = images[current];
  $('drop').hidden = Boolean(img) || guard;
  canvas.hidden = !img;
  $('canvasWrap').classList.toggle('busy', Boolean(img?.busy));
  if (img) $('status').textContent = img.status || 'Waiting…';
  const ready = images.length > 0 && images.every(i => i.scanned && !i.busy);
  $('pasteBtn').disabled = !ready;
  $('pasteBtn').firstChild.textContent = images.length > 1 ? `Paste ${images.length} redacted images ` : 'Paste redacted image ';
  $('copyBtn').disabled = !ready;
  $('downloadBtn').disabled = !ready;
  $('rescan').disabled = !img?.scanned || img.busy;
  renderThumbs();
  renderFindings();
  draw();
}

// ---------- Review interactions (same as the web app) ----------
$('findings').addEventListener('change', e => {
  const img = images[current];
  const t = e.target;
  if (t.dataset.i !== undefined) img.findings[+t.dataset.i].enabled = t.checked;
  if (t.dataset.m !== undefined) img.manual[+t.dataset.m].enabled = t.checked;
  refresh();
});
$('preview').addEventListener('change', () => draw());
$('rescan').addEventListener('click', () => { const img = images[current]; if (img) scan(img, { reuseText: true }); });

function toImageXY(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) * (canvas.width / r.width), y: (e.clientY - r.top) * (canvas.height / r.height) };
}
const hit = (b, p) => p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h;
let drag = null;
canvas.addEventListener('pointerdown', e => { canvas.setPointerCapture(e.pointerId); drag = { start: toImageXY(e), box: null }; });
canvas.addEventListener('pointermove', e => {
  if (!drag) return;
  const p = toImageXY(e), s = drag.start;
  drag.box = { x: Math.min(s.x, p.x), y: Math.min(s.y, p.y), w: Math.abs(p.x - s.x), h: Math.abs(p.y - s.y) };
  draw(drag.box);
});
canvas.addEventListener('pointerup', () => {
  if (!drag) return;
  const img = images[current];
  const { box, start } = drag;
  drag = null;
  if (box && box.w > 6 && box.h > 6) img.manual.push({ ...box, enabled: true });
  else {
    const f = img.findings.find(f => f.boxes.some(b => hit(b, start)));
    const m = img.manual.find(m => hit(m, start));
    if (f) f.enabled = !f.enabled; else if (m) m.enabled = !m.enabled;
  }
  refresh();
});

// ---------- Redacted output ----------
async function redactedBlob(img) {
  const c = new OffscreenCanvas(img.width, img.height);
  const g = c.getContext('2d');
  g.drawImage(img.source, 0, 0);
  g.fillStyle = '#000';
  for (const f of img.findings) if (f.enabled) f.boxes.forEach(b => g.fillRect(b.x, b.y, b.w, b.h));
  for (const m of img.manual) if (m.enabled) g.fillRect(m.x, m.y, m.w, m.h);
  return c.convertToBlob({ type: 'image/png' });   // re-encoding also drops EXIF/GPS metadata
}
const blobToDataURL = blob => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(r.result); r.onerror = () => reject(r.error);
  r.readAsDataURL(blob);
});

// ---------- Guard mode: decide what reaches the page ----------
const sendToTab = msg => chrome.tabs.sendMessage(tabId, msg);

async function finish(kind) {
  for (const b of ['pasteBtn', 'originalBtn', 'cancelBtn']) $(b).disabled = true;
  try {
    if (kind === 'cancel') await sendToTab({ type: 'sg:cancel', id: reqId });
    else {
      const msg = kind === 'original'
        ? { type: 'sg:insert', id: reqId, original: true }
        : {
          type: 'sg:insert', id: reqId,
          images: await Promise.all(images.map(async img => blobToDataURL(await redactedBlob(img)))),
          hidden: images.reduce((n, img) => n + hiddenIn(img), 0),
        };
      const res = await sendToTab(msg);
      if (res?.error) throw new Error(res.error);
    }
    await chrome.tabs.update(tabId, { active: true }).catch(() => {});
    await chrome.windows.update(winId, { focused: true }).catch(() => {});
    window.close();
  } catch (e) {
    $('status').textContent = `Couldn't reach the page (${e.message}). Was the tab closed or reloaded?`;
    $('cancelBtn').disabled = false;
  }
}

async function startGuard() {
  $('guardActions').hidden = false;
  $('toolActions').hidden = true;
  $('dest').innerHTML = 'Before this screenshot goes to <b></b>';
  $('dest').querySelector('b').textContent = site;
  $('previewLabel').textContent = `What ${site} will see`;
  document.title = `ScreenGuard: before it goes to ${site}`;
  $('pasteBtn').addEventListener('click', () => finish('redacted'));
  $('originalBtn').addEventListener('click', () => finish('original'));
  $('cancelBtn').addEventListener('click', () => finish('cancel'));
  addEventListener('keydown', e => {
    if (e.key === 'Escape') finish('cancel');
    if (e.key === 'Enter' && !e.target.closest('textarea, button, summary') && !$('pasteBtn').disabled) finish('redacted');
  });
  $('status').textContent = 'Getting the screenshot from the page…';
  let res;
  try { res = await sendToTab({ type: 'sg:get', id: reqId }); } catch (e) { res = { error: e.message }; }
  if (!res || res.error) {
    $('status').textContent = `Couldn't get the screenshot: ${res?.error || 'no answer from the page'}`;
    return;
  }
  for (const [i, url] of res.images.entries()) {
    images.push(await toImage(await (await fetch(url)).blob(), res.names[i]));
  }
  refresh();
  await scanAll();
}

// ---------- Tool mode: any screenshot, then copy or download ----------
async function loadTool(file) {
  if (!file || !/^image\//.test(file.type)) return;
  images.length = 0; current = 0;
  images.push(await toImage(file, file.name || 'screenshot.png'));
  $('copyStatus').textContent = '';
  refresh();
  await scan(images[0]);
}

function startTool() {
  $('fileInput').addEventListener('change', e => loadTool(e.target.files[0]));
  document.addEventListener('paste', e => {
    if (e.target.closest?.('textarea, input')) return;
    const f = [...(e.clipboardData?.items || [])].find(i => i.type.startsWith('image/'))?.getAsFile();
    if (f) { e.preventDefault(); loadTool(f); }
  });
  const wrap = $('canvasWrap');
  ['dragenter', 'dragover'].forEach(t => wrap.addEventListener(t, e => { e.preventDefault(); wrap.classList.add('over'); }));
  ['dragleave', 'drop'].forEach(t => wrap.addEventListener(t, e => { e.preventDefault(); wrap.classList.remove('over'); }));
  wrap.addEventListener('drop', e => loadTool([...e.dataTransfer.files].find(f => f.type.startsWith('image/'))));

  $('copyBtn').addEventListener('click', async () => {
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': redactedBlob(images[current]) })]);
      // Let the next paste on an AI site through: this copy is already redacted.
      if (ext) chrome.runtime.sendMessage({ type: 'sg:allow-all' }).catch(() => {});
      $('copyStatus').textContent = 'Redacted image copied. Paste it into any AI chat.';
    } catch (e) {
      $('copyStatus').textContent = `Copy failed: ${e.message}`;
    }
  });
  $('downloadBtn').addEventListener('click', async () => {
    const url = URL.createObjectURL(await redactedBlob(images[current]));
    const base = (images[current].name || 'screenshot').replace(/\.[a-z0-9]+$/i, '');
    Object.assign(document.createElement('a'), { href: url, download: `${base}-redacted.png` }).click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  });
}

refreshDevice();
if (guard) startGuard(); else startTool();
refresh();
