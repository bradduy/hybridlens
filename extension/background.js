// ScreenGuard service worker: opens the review window when a content script holds back a screenshot,
// and tells the page when that window is closed without a decision (the paste is then cancelled).
// Images never pass through here: the review window fetches them straight from the tab.

const W = 1180, H = 820;

async function reviews() {
  return (await chrome.storage.session.get({ reviews: {} })).reviews;
}

async function openReview(tab, { id, site, count }) {
  const params = new URLSearchParams({ tab: tab.id, win: tab.windowId, id, site, count });
  const opts = { url: chrome.runtime.getURL(`review.html?${params}`), type: 'popup', width: W, height: H, focused: true };
  try {
    // Centre it over the browser window the screenshot was pasted in.
    const w = await chrome.windows.get(tab.windowId);
    opts.width = Math.min(W, w.width);
    opts.height = Math.min(H, w.height);
    opts.left = Math.round(w.left + (w.width - opts.width) / 2);
    opts.top = Math.round(w.top + (w.height - opts.height) / 2);
  } catch { /* fall back to the default position */ }
  const win = await chrome.windows.create(opts);
  const map = await reviews();
  map[win.id] = { tab: tab.id, id };
  await chrome.storage.session.set({ reviews: map });
}

chrome.runtime.onMessage.addListener((msg, sender) => {
  if (msg?.type === 'sg:review' && sender.tab) openReview(sender.tab, msg);
  if (msg?.type === 'sg:open-tool') chrome.tabs.create({ url: chrome.runtime.getURL('review.html') });
  if (msg?.type === 'sg:allow-all') allowNextPaste();
});

// The user copied an already-redacted image from the ScreenGuard tool: let their next paste on an
// AI site through instead of reviewing it twice. Only tabs running the content script answer.
async function allowNextPaste() {
  for (const t of await chrome.tabs.query({})) chrome.tabs.sendMessage(t.id, { type: 'sg:allow' }).catch(() => {});
}

chrome.windows.onRemoved.addListener(async winId => {
  const map = await reviews();
  const r = map[winId];
  if (!r) return;
  delete map[winId];
  await chrome.storage.session.set({ reviews: map });
  // If the window already pasted or cancelled, the page ignores this.
  chrome.tabs.sendMessage(r.tab, { type: 'sg:closed', id: r.id }).catch(() => {});
});
