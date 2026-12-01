// ScreenGuard toolbar popup: on/off switch, privacy rules, Gemini Nano status and download.
import * as AI from './lib/ai.js';

const $ = id => document.getElementById(id);
const firebaseReady = AI.init();

function setChip(text, kind) { const c = $('chipDevice'); c.textContent = text; c.className = `chip ${kind || ''}`; }

async function refreshDevice() {
  const status = await AI.deviceStatus();
  $('enableDevice').hidden = true;
  if (!firebaseReady) setChip('Rules only: Firebase not configured', 'warn');
  else if (status === 'available') setChip('Gemini Nano ready on this device', 'ok');
  else if (status === 'downloadable' || status === 'downloading') {
    setChip('Gemini Nano not downloaded yet: rules only', 'warn');
    $('enableDevice').hidden = false;
  } else setChip('Gemini Nano unavailable in this Chrome: rules only', 'warn');
}

// Downloading must start from a click. Chrome keeps downloading if the popup closes.
$('enableDevice').addEventListener('click', async () => {
  $('enableDevice').disabled = true;
  try {
    await AI.enableDeviceModel(p => setChip(`Downloading Gemini Nano ${Math.round(p * 100)}%`, 'warn'));
  } catch (e) {
    setChip(`Download failed: ${e.message}`, 'bad');
  }
  $('enableDevice').disabled = false;
  refreshDevice();
});

const { enabled, policy } = await chrome.storage.local.get({ enabled: true, policy: '' });
$('enabled').checked = enabled;
$('policy').value = policy;
$('enabled').addEventListener('change', e => chrome.storage.local.set({ enabled: e.target.checked }));
let t;
$('policy').addEventListener('input', e => { clearTimeout(t); t = setTimeout(() => chrome.storage.local.set({ policy: e.target.value.trim() }), 300); });
$('openTool').addEventListener('click', () => { chrome.runtime.sendMessage({ type: 'sg:open-tool' }); window.close(); });

refreshDevice();
