// ScreenGuard redaction benchmark. Runs the app's real pipeline (js/scan.js) on the
// labelled cases in cases.js, on this device:
//   • Rules only     — the deterministic rule engine (what runs when Nano is unavailable)
//   • Rules + Nano   — the app's default path, repeated RUNS times (Nano is not deterministic)
// Scoring (strict): a must-hide item counts as hidden only if every OCR word of every
// occurrence is covered. A must-keep item counts as over-redacted if any of its words is hidden.
// Items the OCR could not read are reported separately and excluded from recall.

import * as AI from '../js/ai.js';
import { readText, detectPrivate } from '../js/scan.js';
import { locate } from '../js/detect.js';
import { CASES } from './cases.js';

const firebaseReady = AI.init();
const POLICY = 'Also hide customer names, prices and contract values, and any internal hostnames or URLs.';
const $ = id => document.getElementById(id);
const log = msg => { $('log').textContent += `${msg}\n`; $('log').scrollTop = 1e9; };

function score(doc, kase, findings) {
  const hidden = new Set(findings.flatMap(f => f.words));
  const items = kase.hide.map(([text, group]) => {
    const hits = locate(doc, text);
    if (!hits.length) return { text, group, status: 'ocr-miss' };
    const ok = hits.every(ws => ws.every(w => hidden.has(w)));
    return { text, group, status: ok ? 'hidden' : 'missed' };
  });
  const keep = kase.keep.map(text => {
    const hits = locate(doc, text);
    if (!hits.length) return { text, status: 'ocr-miss' };
    const over = hits.some(ws => ws.some(w => hidden.has(w)));
    return { text, status: over ? 'over-redacted' : 'kept' };
  });
  return { items, keep };
}

const pct = (a, b) => (b ? `${Math.round((100 * a) / b)}%` : '–');

function summarize(results) {
  // results: [{ case, mode, run, items, keep, ms }]
  const modes = [...new Set(results.map(r => r.mode))];
  const groups = [...new Set(results.flatMap(r => r.items.map(i => i.group)))];
  const rows = [];
  for (const mode of modes) {
    const rs = results.filter(r => r.mode === mode);
    const items = rs.flatMap(r => r.items).filter(i => i.status !== 'ocr-miss');
    const keep = rs.flatMap(r => r.keep).filter(k => k.status !== 'ocr-miss');
    const byGroup = Object.fromEntries(groups.map(g => {
      const gi = items.filter(i => i.group === g);
      return [g, pct(gi.filter(i => i.status === 'hidden').length, gi.length)];
    }));
    // Per-run full-case success: every must-hide item of the case hidden.
    const perfect = rs.filter(r => r.items.every(i => i.status !== 'missed')).length;
    const ms = rs.map(r => r.ms).sort((a, b) => a - b);
    rows.push({
      mode,
      recall: pct(items.filter(i => i.status === 'hidden').length, items.length),
      hiddenOf: `${items.filter(i => i.status === 'hidden').length}/${items.length}`,
      byGroup,
      overRedaction: pct(keep.filter(k => k.status === 'over-redacted').length, keep.length),
      perfectScreens: `${perfect}/${rs.length}`,
      medianMs: ms[Math.floor(ms.length / 2)],
    });
  }
  return { groups, rows };
}

function renderSummary({ groups, rows }) {
  const head = ['Detector', 'Must-hide items hidden', ...groups, 'Must-keep text over-redacted', 'Screens fully redacted', 'Median detect time'];
  $('summary').innerHTML = `<table><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${
    rows.map(r => `<tr><td>${r.mode}</td><td><b>${r.recall}</b> (${r.hiddenOf})</td>${
      groups.map(g => `<td>${r.byGroup[g]}</td>`).join('')}<td>${r.overRedaction}</td><td>${r.perfectScreens}</td><td>${(r.medianMs / 1000).toFixed(1)} s</td></tr>`).join('')
  }</tbody></table>`;
}

function renderMisses(results) {
  const misses = {};
  for (const r of results) for (const i of r.items) if (i.status === 'missed') {
    const k = `${r.mode} · ${r.case} · ${i.text}`;
    misses[k] = (misses[k] || 0) + 1;
  }
  const over = {};
  for (const r of results) for (const k of r.keep) if (k.status === 'over-redacted') {
    const key = `${r.mode} · ${r.case} · ${k.text}`;
    over[key] = (over[key] || 0) + 1;
  }
  const ocr = new Set(results.flatMap(r => [...r.items, ...r.keep].filter(i => i.status === 'ocr-miss').map(i => `${r.case} · ${i.text}`)));
  const list = (o, unit) => Object.entries(o).map(([k, n]) => `<li>${k} (${n}${unit})</li>`).join('') || '<li>None</li>';
  $('details').innerHTML = `<h3>Missed must-hide items</h3><ul>${list(misses, '×')}</ul>
    <h3>Over-redacted must-keep text</h3><ul>${list(over, '×')}</ul>
    <h3>Not read by OCR (excluded)</h3><ul>${[...ocr].map(t => `<li>${t}</li>`).join('') || '<li>None</li>'}</ul>`;
}

async function run() {
  const runs = Math.max(1, +$('runs').value || 3);
  $('runBtn').disabled = true;
  $('log').textContent = '';
  const status = await AI.deviceStatus();
  const nanoOK = firebaseReady && status === 'available';
  log(`Gemini Nano: ${status}. Runs per case with Nano: ${nanoOK ? runs : 0}.`);
  const results = [];
  const t0 = performance.now();
  for (const kase of CASES) {
    const canvas = kase.draw();
    const tOcr = performance.now();
    const doc = await readText(canvas, canvas.width, canvas.height);
    const ocrMs = performance.now() - tOcr;
    let t = performance.now();
    const rules = await detectPrivate(doc, POLICY, { useNano: false });
    results.push({ case: kase.id, mode: 'Rules only', run: 1, ms: performance.now() - t, ocrMs, ...score(doc, kase, rules.findings) });
    log(`${kase.id}: OCR ${(ocrMs / 1000).toFixed(1)} s, rules done`);
    if (!nanoOK) continue;
    for (let r = 1; r <= runs; r++) {
      t = performance.now();
      const res = await detectPrivate(doc, POLICY, { useNano: true });
      const ms = performance.now() - t;
      if (res.nano?.error) log(`  run ${r}: Nano failed (${res.nano.error})`);
      const s = score(doc, kase, res.findings);
      results.push({ case: kase.id, mode: 'Rules + Gemini Nano', run: r, ms, ocrMs, nano: res.nano, ...s });
      log(`  run ${r}: ${s.items.filter(i => i.status === 'hidden').length}/${s.items.filter(i => i.status !== 'ocr-miss').length} hidden, ${(ms / 1000).toFixed(1)} s`);
    }
  }
  const summary = summarize(results);
  renderSummary(summary);
  renderMisses(results);
  const report = {
    date: new Date().toISOString(), userAgent: navigator.userAgent, nano: status, runsPerCase: runs,
    policy: POLICY, totalSeconds: Math.round((performance.now() - t0) / 1000), summary, results,
  };
  $('json').textContent = JSON.stringify(report, null, 2);
  window.benchReport = report;
  log(`Done in ${report.totalSeconds} s.`);
  $('runBtn').disabled = false;
}

$('runBtn').addEventListener('click', run);
$('preview').addEventListener('click', () => {
  const wrap = $('cases');
  wrap.innerHTML = '';
  for (const k of CASES) { const c = k.draw(); c.title = k.id; wrap.appendChild(c); }
});
