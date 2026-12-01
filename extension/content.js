// ScreenGuard content script (runs on AI chat sites).
// Holds back screenshots on their way into the page (paste, drag-and-drop, file picker), opens the
// ScreenGuard review window, then inserts the redacted copy where the original was going.
// The site never receives the original unless the user explicitly chooses "Paste original".
(() => {
  if (window.__screenGuard) return;
  window.__screenGuard = true;

  const RASTER = /^image\/(png|jpeg|webp|bmp)$/;
  const site = location.hostname.replace(/^www\./, '');
  const pending = new Map();   // id → { kind, target, images, others, x, y }
  let enabled = true;
  let inserting = false;       // true while we dispatch our own events
  let bypassUntil = 0;         // allow the next paste through (user pasted a copied redacted image)

  chrome.storage.local.get({ enabled: true }).then(v => { enabled = v.enabled; }).catch(() => {});
  chrome.storage.onChanged.addListener(c => { if (c.enabled) enabled = c.enabled.newValue; });

  const alive = () => Boolean(chrome.runtime?.id);   // false after the extension is reloaded
  const shouldGuard = () => enabled && !inserting && Date.now() > bypassUntil && alive();
  const split = files => ({ images: files.filter(f => RASTER.test(f.type)), others: files.filter(f => !RASTER.test(f.type)) });

  function filesOf(dt) {
    if (!dt) return [];
    const files = [...(dt.files || [])];
    if (files.length) return files;
    return [...(dt.items || [])].filter(i => i.kind === 'file').map(i => i.getAsFile()).filter(Boolean);
  }

  function hold(req) {
    const id = crypto.randomUUID();
    pending.set(id, req);
    toast('checking', id);
    chrome.runtime.sendMessage({ type: 'sg:review', id, site, count: req.images.length }).catch(() => {
      pending.delete(id);
      toast('error');
    });
  }

  // ---- Intercept: capture phase on window runs before the site's own listeners ----
  addEventListener('paste', e => {
    if (!shouldGuard()) return;
    const { images, others } = split(filesOf(e.clipboardData));
    if (!images.length) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    hold({ kind: 'paste', target: e.target, images, others });
  }, true);

  addEventListener('drop', e => {
    if (!shouldGuard()) return;
    const { images, others } = split(filesOf(e.dataTransfer));
    if (!images.length) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    hold({ kind: 'drop', target: e.target, images, others, x: e.clientX, y: e.clientY });
  }, true);

  // File pickers fire "input" then "change"; sites listen to either.
  const pickers = new WeakMap();   // input → id, so the "change" after "input" is swallowed too
  for (const type of ['input', 'change']) {
    addEventListener(type, e => {
      const input = e.target;
      if (!(input instanceof HTMLInputElement) || input.type !== 'file' || inserting) return;
      if (pickers.has(input)) { e.stopImmediatePropagation(); return; }
      if (!shouldGuard()) return;
      const { images, others } = split([...(input.files || [])]);
      if (!images.length) return;
      e.stopImmediatePropagation();
      const req = { kind: 'input', target: input, images, others };
      pickers.set(input, true);
      setTimeout(() => pickers.delete(input), 0);   // after the paired event in this task
      hold(req);
    }, true);
  }

  // ---- Put files back where they were going ----
  function deliver(req, files) {
    const dt = new DataTransfer();
    for (const f of [...files, ...req.others]) dt.items.add(f);
    const target = req.target?.isConnected ? req.target : (document.activeElement || document.body);
    inserting = true;
    try {
      if (req.kind === 'paste') {
        target.focus?.();
        target.dispatchEvent(new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true, composed: true }));
      } else if (req.kind === 'drop') {
        for (const type of ['dragenter', 'dragover', 'drop']) {
          target.dispatchEvent(new DragEvent(type, {
            dataTransfer: dt, bubbles: true, cancelable: true, composed: true, clientX: req.x, clientY: req.y,
          }));
        }
      } else {
        target.files = dt.files;
        target.dispatchEvent(new Event('input', { bubbles: true }));
        target.dispatchEvent(new Event('change', { bubbles: true }));
      }
    } finally {
      inserting = false;
    }
  }

  const toDataURL = file => new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(file);
  });

  async function fromDataURL(url, name) {
    const blob = await (await fetch(url)).blob();
    const base = (name || 'screenshot').replace(/\.[a-z0-9]+$/i, '');
    return new File([blob], `${base}-redacted.png`, { type: 'image/png' });
  }

  chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
    const req = pending.get(msg?.id);
    switch (msg?.type) {
      case 'sg:get':
        if (!req) { reply({ error: 'This screenshot is no longer waiting. Paste it again.' }); return false; }
        Promise.all(req.images.map(toDataURL))
          .then(images => reply({ images, names: req.images.map(f => f.name), site }))
          .catch(e => reply({ error: e.message }));
        return true;
      case 'sg:insert':
        if (!req) { reply({ error: 'This screenshot is no longer waiting.' }); return false; }
        pending.delete(msg.id);
        (msg.original
          ? Promise.resolve(req.images)
          : Promise.all(msg.images.map((u, i) => fromDataURL(u, req.images[i]?.name))))
          .then(files => {
            deliver(req, files);
            toast(msg.original ? 'original' : 'done', null, msg.hidden);
            reply({ ok: true });
          })
          .catch(e => { toast('error'); reply({ error: e.message }); });
        return true;
      case 'sg:cancel':
      case 'sg:closed':
        if (req) { pending.delete(msg.id); toast('cancelled'); }
        return false;
      case 'sg:allow':
        bypassUntil = Date.now() + 60_000;
        if (document.visibilityState === 'visible') toast('allow');
        return false;
      default:
        return false;
    }
  });

  // ---- Status toast (shadow DOM, so the site's CSS can't touch it) ----
  let host = null, hideTimer = null;
  const MESSAGES = {
    checking: ['Checking this screenshot on your device', `It won't reach ${site} until you approve it in the ScreenGuard window.`],
    done: ['Redacted screenshot added', null],
    original: ['Original screenshot added', 'You chose to paste it without redaction.'],
    cancelled: ['Paste cancelled', 'Nothing was added to the page.'],
    allow: ['Ready for your redacted copy', 'Paste it now. ScreenGuard lets the next paste through.'],
    error: ['ScreenGuard could not open', 'Reload this page and try again.'],
  };

  function toast(kind, id, hidden) {
    if (!host) {
      host = document.createElement('screenguard-toast');
      const root = host.attachShadow({ mode: 'closed' });
      root.innerHTML = `<style>
        .t{position:fixed;right:20px;bottom:20px;z-index:2147483647;display:flex;gap:12px;align-items:flex-start;
          max-width:360px;padding:14px 16px;border-radius:14px;background:#18181b;color:#fafafa;
          font:500 14px/1.45 ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;
          box-shadow:0 12px 32px -8px rgba(0,0,0,.45),0 0 0 1px rgba(255,255,255,.08);
          transition:opacity .2s,transform .2s}
        .t.off{opacity:0;transform:translateY(8px);pointer-events:none}
        svg{flex:none;width:22px;height:22px;margin-top:1px}
        b{display:block;font-weight:650}
        p{margin:2px 0 0;color:#a1a1aa}
        button{margin-top:8px;padding:0;border:0;background:none;color:#c4b5fd;font:inherit;cursor:pointer;text-decoration:underline}
      </style><div class="t off" role="status" aria-live="polite"><svg viewBox="0 0 24 24"><path fill="#a78bfa" d="M12 2 4 5v6c0 5 3.4 9.4 8 11 4.6-1.6 8-6 8-11V5l-8-3Z"/><rect x="7.5" y="10" width="9" height="3" rx="1" fill="#18181b"/></svg><div><b></b><p></p><button hidden>Paste without checking</button></div></div>`;
      host.$ = s => root.querySelector(s);
      host.$('button').addEventListener('click', () => {
        const rid = host.$('button').dataset.id;
        const req = pending.get(rid);
        if (!req) return;
        pending.delete(rid);
        deliver(req, req.images);
        toast('original');
      });
      document.documentElement.appendChild(host);
    }
    const [title, body] = MESSAGES[kind];
    host.$('b').textContent = title;
    const detail = kind === 'done' ? `${hidden || 0} item${hidden === 1 ? '' : 's'} hidden before it reached ${site}.` : body;
    host.$('p').textContent = detail || '';
    const btn = host.$('button');
    btn.hidden = kind !== 'checking';
    btn.dataset.id = id || '';
    host.$('.t').classList.remove('off');
    clearTimeout(hideTimer);
    if (kind !== 'checking') hideTimer = setTimeout(() => host.$('.t').classList.add('off'), 5000);
  }
})();
