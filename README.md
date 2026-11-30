# ScreenGuard

**Hide what's private before AI sees your screenshot.**
Gemini Nano on your device finds and blacks out names, keys, account numbers and anything your own rules
say, so the cloud AI only ever receives the redacted copy.

[![Live demo](https://img.shields.io/badge/live%20demo-bradduy.github.io%2Fhybridlens-18181b)](https://bradduy.github.io/hybridlens/)
[![Demo video](https://img.shields.io/badge/demo%20video-YouTube%202%3A35-red)](https://youtu.be/BBnfj_aVgmA)
[![Firebase AI Logic](https://img.shields.io/badge/Firebase%20AI%20Logic-hybrid%20inference-ffa000)](https://firebase.google.com/docs/ai-logic)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE)

Built for the [#BuildHybridAI Hackathon](https://firebasehybridaihackathon.devpost.com/) (Google × Firebase),
**Web / Chrome** track.

![ScreenGuard home page: paste a screenshot, Gemini Nano hides what's private on the device](docs/screenshots/hero.png)

**▶ Watch the 2:35 demo:** the live app in Chrome, the on-device scan, the cloud answer, the offline fallback
and the benchmark.

[![ScreenGuard demo video on YouTube](https://img.youtube.com/vi/BBnfj_aVgmA/maxresdefault.jpg)](https://youtu.be/BBnfj_aVgmA)

| | |
|---|---|
| **99.7%** of private items hidden with Gemini Nano, against **46%** for rules alone | [benchmark](#benchmark), 11 labelled screenshots × 5 runs |
| **0 bytes** of raw screenshot or OCR text sent to the cloud | scanning is `ONLY_ON_DEVICE`, with no cloud fallback by design |
| **~3 s** cloud answer about the redacted image, **still works offline** | `PREFER_IN_CLOUD` with an automatic fallback to Gemini Nano |
| **0** servers, accounts or databases | static site; the screenshot never leaves the browser tab |

---

## Contents

- [The problem](#the-problem)
- [Who it's for](#who-its-for)
- [How it works](#how-it-works)
- [Architecture](#architecture)
- [Detection logic](#detection-logic)
- [Hybrid inference: two models, two routing policies](#hybrid-inference-two-models-two-routing-policies)
- [Benchmark](#benchmark)
- [Privacy and security model](#privacy-and-security-model)
- [UI and UX](#ui-and-ux)
- [Run it](#run-it)
- [Project structure](#project-structure)
- [Limitations and roadmap](#limitations-and-roadmap)

## The problem

Screenshots are now the main way people, and AI agents, show a screen to a cloud model. A screenshot taken
to ask about one error message also captures the customer, the card number and the API key next to it.

- **PixelLeak, Sep 2026:** AI coding agents pushed **13,000+ internal screenshots from 300+ companies** to
  public GitHub repos, including customer billing records, unnoticed by security teams
  ([Help Net Security](https://www.helpnetsecurity.com/2026/09/30/ai-coding-agents-github-screenshot-leak/)).
- **Images are the #2 data type** in uploads to generative-AI tools flagged by data-loss-prevention tools
  (Verizon DBIR 2026, via [The Register](https://www.theregister.com/ai-ml/2026/05/19/shadow-ai-surges-in-the-workplace/5242868)).
- **~223 sensitive-data-to-AI incidents per organization, every month**
  ([Netskope, via TechRadar](https://www.techradar.com/pro/security/average-organization-now-reporting-over-200-genai-related-data-policy-violations-each-month)).
- **1 in 5 Americans** say they have accidentally shared a screenshot containing private information
  ([Smallpdf survey](https://smallpdf.com/blog/screenshotted-to-death)).

Why existing fixes fall short:

- **Regex redaction** catches emails and card numbers but not context: a customer's name in a billing table,
  a contract price, a street address. On our benchmark, rules alone hid only **46%** of the private items.
- **Asking a cloud model what to hide** works, but it means sending the raw screenshot to the cloud, which is
  the leak you were trying to prevent.
- **Blocking AI tools** pushes people to personal accounts ("shadow AI"), where nobody can see the leak.

ScreenGuard uses hybrid AI the other way round: the **on-device model is the gatekeeper** that understands
context, and the **cloud model is the power tool** that only sees what the gatekeeper lets through.

## Who it's for

People who paste screenshots into AI chatbots as part of their daily work:

| Who | When it hurts | What leaks |
|---|---|---|
| **Customer-support agents** | Escalating a billing ticket: "summarize this thread and draft a reply" | Customer names, emails, phone numbers, addresses, card numbers, contract values |
| **Developers and SREs** | Debugging: "why did this job fail?" with a terminal, log or dashboard screenshot | API keys, tokens, passwords, internal hostnames and IPs, customer IDs in URLs |
| **Finance and operations** | Explaining a spreadsheet, invoice or bank transfer to an assistant | Account numbers, IBANs, salaries, prices, counterparties |

It is also for the **security teams** behind them. ScreenGuard gives people a safe way to keep using AI,
instead of a ban they will work around. Every request ends with a [privacy receipt](#4-privacy-receipt).

## How it works

### 1. Scan on the device, then review

Paste a screenshot (<kbd>Ctrl</kbd>/<kbd>⌘</kbd>+<kbd>V</kbd>), drop a file or try the sample. Optionally add
rules in plain English, such as *"Also hide customer names, prices and internal URLs"*. ScreenGuard reads the
text locally, then the rule engine and Gemini Nano mark what to hide. Each item shows **what caught it**: a
fast **Rule** or **Gemini Nano**.

![Scan results: private items boxed in red, each tagged Rule or Gemini Nano; four false positives un-hidden by the user](docs/screenshots/scan-review.png)

*In this real run, Nano hid 4 harmless items as well (a workspace name, an error class, a number and a
function name). One click on each shows it again: review is part of the product.*

### 2. See exactly what the cloud will see

The **Cloud view** switch shows the image as it will be sent: black boxes, no red hints. Drag across the image
to hide anything else.

### 3. Ask the cloud AI, safely

Only the redacted PNG and your question are sent to Gemini in the cloud. A badge shows where the answer came
from: **ANSWERED IN CLOUD** (about 3 s), or **ANSWERED ON-DEVICE (cloud fallback)** when there is no network.

![Cloud view on the left shows black redactions; on the right, the answer badge reads ANSWERED IN CLOUD in 3058 ms](docs/screenshots/cloud-answer.png)

### 4. Privacy receipt

After each request: which model answered, what was sent (size, SHA-256 fingerprint), what was hidden, and what
never left the device.

<img src="docs/screenshots/privacy-receipt.png" width="460" alt="Privacy receipt: answered by Gemini in the cloud, only the redacted 1200×660 PNG was sent, SHA-256, hidden items by category, and what never left the device">

### 5. Offline? It still answers

Cut the network (on a plane, on a locked-down network) and ask again. Firebase AI Logic falls back to Gemini
Nano automatically: same app, same question, no error, zero cost.

![Offline: the badge reads ANSWERED ON-DEVICE (cloud fallback) after 13.4 s](docs/screenshots/offline-fallback.png)

You can also **copy** or **download** the redacted image and paste it into any AI tool.

## Architecture

Everything left of the dashed boundary runs in a single Chrome tab. There is no ScreenGuard backend.

```mermaid
flowchart TB
  subgraph device["Your device: one Chrome tab"]
    IMG["Screenshot<br/>paste · drop · file"] --> OCR["OCR<br/>Tesseract.js 6, WebAssembly worker<br/>English + Vietnamese"]
    OCR --> RULES["Rule engine<br/>17 regex rules, Luhn check"]
    OCR --> SCAN["scanModel<br/>Gemini Nano · ONLY_ON_DEVICE"]
    RULES --> MERGE["Locate in OCR word boxes<br/>drop anything not in the image<br/>merge overlaps"]
    SCAN --> MERGE
    MERGE --> REVIEW["Human review<br/>click to show / drag to hide"]
    REVIEW --> PNG["Redacted PNG<br/>re-encoded, metadata stripped"]
    PNG --> ASK["askModel<br/>Firebase AI Logic · PREFER_IN_CLOUD"]
    ASK -. "offline or cloud error" .-> NANO["Gemini Nano<br/>on-device answer"]
  end
  ASK == "redacted PNG + question<br/>App Check token" ==> CLOUD["Gemini in the cloud<br/>Gemini Developer API<br/>via Firebase AI Logic"]
```

| Layer | Technology | File |
|---|---|---|
| UI | Vanilla HTML/CSS/JS, no build step, dark and light themes | [`index.html`](index.html), [`style.css`](style.css), [`app.js`](app.js) |
| OCR | Tesseract.js 6 in a Web Worker; small images are upscaled 2× for UI text | [`js/ocr.js`](js/ocr.js) |
| Rules, matching, merging | 17 deterministic rules, candidate extraction, locate-in-OCR, box mapping | [`js/detect.js`](js/detect.js) |
| Detection pipeline | Rules → Gemini Nano → merged findings; shared by the app and the benchmark | [`js/scan.js`](js/scan.js) |
| AI | Firebase AI Logic (`firebase@13.3.0`), two hybrid models, App Check | [`js/ai.js`](js/ai.js) |
| Abuse protection | Firebase App Check with reCAPTCHA Enterprise, enforced for AI Logic | [`firebase-config.js`](firebase-config.js) |
| Evaluation | 11 labelled screenshots, strict scoring | [`bench/`](bench/) |

## Detection logic

```mermaid
flowchart TB
  A["OCR document<br/>lines, words, boxes"] --> B["1 · Rules<br/>emails, phones, cards (Luhn), IBANs, IDs,<br/>passwords, API keys, JWTs, IPs, internal hosts,<br/>chat-message authors"]
  A --> C["2 · Candidates<br/>multi-word capitalized names, money amounts<br/>(skip those a rule already covers)"]
  A --> D["3 · Nano pass 1, per chunk of ≤1,400 chars<br/>extract personal data and secrets<br/>JSON schema output"]
  C --> E["4 · Nano pass 2, batches of 20 candidates<br/>hide or keep, using your rules<br/>output limited to candidate ids"]
  B --> F["5 · Locate every item in the OCR words<br/>hallucinations have no match and are dropped"]
  D --> F
  E --> F
  F --> G["6 · Merge overlaps, pad boxes,<br/>tag source: Rule / Gemini Nano"]
```

Why it is built this way:

- **Rules first, AI for context.** Rules are instant and deterministic (card numbers are Luhn-checked), so
  cards, keys, passwords and IBANs never depend on the model. Nano adds what rules can't see: names, addresses, prices, customer
  companies.
- **Two focused passes instead of one broad prompt.** A small on-device model is far more reliable when each
  prompt asks for one thing. Pass 1 extracts personal data freely; pass 2 classifies pre-extracted candidates
  against the user's rules.
- **Constrained output.** Both passes use `responseConstraint` (JSON Schema). In pass 2 the model can only
  answer with candidate ids from an `enum`, so it cannot invent text.
- **Hallucination-proof redaction.** Every reported item must be found again in the OCR words before it gets
  a box. A hallucinated item has no match and is dropped, so the boxes always cover real text.
- **Small context, full coverage.** Long screenshots are split into whole-line chunks and candidate batches
  with only their neighbouring lines as context, so the end of a long log is checked as carefully as the
  start.
- **Fail soft.** A failed Nano step is counted and skipped; the rest of the results are kept, and the UI says
  how many steps failed. If Nano is unavailable, the rule engine still runs. **It never falls back to the
  cloud for scanning.**
- **Chat-aware.** A rule hides message authors in Slack, Teams or Messenger headers ("Kevin Tran 10:45 AM"),
  added after the benchmark showed Nano missing them in 4 of 5 runs.

## Hybrid inference: two models, two routing policies

The same SDK routes the two jobs differently, because their privacy requirements are different:

| Job | Model | Firebase AI Logic mode | If on-device is unavailable | Why |
|---|---|---|---|---|
| **Decide what's private** | Gemini Nano in Chrome | `InferenceMode.ONLY_ON_DEVICE` | Local rule engine; **never the cloud** | Raw screenshot text must not leave the device |
| **Answer your question** about the redacted image | Gemini in the cloud (`gemini-3.5-flash-lite`) | `InferenceMode.PREFER_IN_CLOUD` | SDK falls back to Gemini Nano | Best answer quality online, still works offline |

```js
// js/ai.js (simplified)
const scanModel = getGenerativeModel(ai, {
  mode: InferenceMode.ONLY_ON_DEVICE,
  onDeviceParams: { createOptions, promptOptions: { responseConstraint: SCAN_SCHEMA } },
});

const askModel = getGenerativeModel(ai, {
  mode: InferenceMode.PREFER_IN_CLOUD,
  inCloudParams: { model: cloudModel },
});

const result = await askModel.generateContent([prompt, { inlineData: redactedPng }]);
result.response.inferenceSource; // ON_DEVICE or IN_CLOUD → the badge and the privacy receipt
```

Routing is checked at runtime, not just configured. Every scan step checks `inferenceSource` and throws away
the result unless it is `ON_DEVICE`, and the answer badge and receipt are driven by `inferenceSource`, so users see where
each answer was generated.

```mermaid
sequenceDiagram
  participant U as User
  participant App as ScreenGuard (tab)
  participant SDK as Firebase AI Logic SDK
  participant Nano as Gemini Nano (device)
  participant Cloud as Gemini (cloud)
  U->>App: Scan
  App->>SDK: scanModel.generateContent(OCR text) · ONLY_ON_DEVICE
  SDK->>Nano: prompt (never leaves the device)
  Nano-->>App: items to hide (JSON)
  U->>App: Ask "why did the refund job fail?"
  App->>SDK: askModel.generateContent(question + redacted PNG) · PREFER_IN_CLOUD
  alt online
    SDK->>Cloud: redacted PNG + question (App Check)
    Cloud-->>App: answer · inferenceSource = IN_CLOUD
  else offline or cloud error
    SDK->>Nano: same request
    Nano-->>App: answer · inferenceSource = ON_DEVICE
  end
  App-->>U: answer + badge + privacy receipt
```

## Benchmark

[`bench/`](bench/) runs ScreenGuard's real detection pipeline ([`js/scan.js`](js/scan.js), the same code the
app uses) on **11 fictional, labelled screenshots**: a support chat, a billing table, a terminal log, an email
thread, an HR sheet, a CRM note, a bank transfer, a Vietnamese chat, standup notes, a team chat and the app's
sample. Each lists what must be hidden and what must stay visible. Everything runs on the device; Gemini
Nano runs 5 times per screenshot because its output varies.

| Detector | Must-hide items hidden | Names | Contact | Money | Network | Credentials | IDs | Customers | Must-keep text hidden by mistake | Screens fully redacted | Median time |
|---|---|---|---|---|---|---|---|---|---|---|---|
| Rules only (no on-device AI) | **46%** (31/68) | 13% | 67% | 42% | 100% | 100% | 100% | 0% | 0% | 0/11 | <0.1 s |
| Rules + Gemini Nano (default) | **99.7%** (339/340) | 99% | 100% | 100% | 100% | 100% | 100% | 100% | 17% | 54/55 | 9.6 s |

Chrome 158 on an Apple-silicon MacBook, Gemini Nano via Firebase AI Logic `ONLY_ON_DEVICE`, Nov 30 2026.
Raw data: [`bench/results.json`](bench/results.json). Run it yourself at
[`/bench/`](https://bradduy.github.io/hybridlens/bench/) (needs Chrome with Gemini Nano).

What it shows, honestly:

- **Regex alone misses most of what matters.** It catches cards, IBANs, emails, keys and IPs, but not names,
  street addresses, prices or customer companies. Those are exactly the items on-device AI adds.
- **The one remaining miss** was a customer name in 1 of 5 runs. Nano is not deterministic, which is why the
  review step is part of the product, not an afterthought.
- **It errs on the side of hiding.** 17% of must-keep text was hidden by mistake: plan names ("Enterprise"),
  job titles and a bank name. The user can click to show them again.
- **Found by the benchmark and fixed:** Nano missed a chat message author in 4 of 5 runs, so a rule now covers
  chat headers. The baseline before that fix (10 screenshots, 98% hidden) is in
  [`bench/results-baseline.json`](bench/results-baseline.json); the team-chat screenshot was added afterwards to
  test other header formats.
- Two strings the OCR misread (a password and a function name) are excluded from the scores; the password was
  still hidden by the password rule.

End-to-end timings from live runs on the same laptop (the app's sample screenshot, 1200×660):

| Step | Where | Time |
|---|---|---|
| OCR + rules + Gemini Nano scan | Device | 15.7 s to 30.9 s |
| Answer about the redacted image, online | Cloud (`gemini-3.5-flash-lite`) | about 3 s |
| Same question, offline | Device (Gemini Nano fallback) | 13.4 s to 19.2 s |

## Privacy and security model

| Data | Leaves the device? |
|---|---|
| Original screenshot | **Never.** It stays in the tab's memory and is not stored. |
| OCR text and detection results | **Never.** Scanning is `ONLY_ON_DEVICE`; a step not run on the device is discarded. |
| Redacted PNG + your question | **Only when you press _Send redacted image_**, to Gemini via Firebase AI Logic. |
| Downloads only | App files, fonts, Firebase SDK, Tesseract engine and language data, Gemini Nano model (once, then cached). |

- **Redaction is burned in.** The image is re-drawn on a canvas with opaque boxes and re-encoded as PNG, which
  also strips EXIF/GPS metadata. The prompt tells the cloud model not to guess what's under the boxes.
- **Fails closed.** If Gemini Nano is missing or fails, ScreenGuard uses the rule engine and tells you. It
  never sends raw text to the cloud to make up for it.
- **App Check** (reCAPTCHA Enterprise) is enforced for Firebase AI Logic, so only this web app can call the
  Gemini API with its project quota. The Firebase web config in [`firebase-config.js`](firebase-config.js) is
  public by design; App Check is what protects it.
- **No accounts, no backend, no database, no analytics.**

## UI and UX

- **One screen, four steps:** your screenshot → your privacy rules → review what gets hidden → ask the cloud.
  The screenshot stays pinned on the left while you work through the steps on the right.
- **Status at a glance:** chips in the header show whether Gemini Nano is ready (or needs a one-click download)
  and whether Firebase AI Logic is configured, with the cloud model's name.
- **Plain-language rules** with one-click suggestions (coworker names, money amounts, codenames, company names).
- **Human in the loop:** click a box to show or hide it, drag to hide anything, a live "N of M hidden" count,
  and the **Cloud view** switch.
- **Explainable:** each item is tagged **Rule** or **Gemini Nano**, and every answer gets a route badge and a
  privacy receipt.
- **Dark and light themes** that follow the system, with a manual toggle.

![ScreenGuard in dark mode](docs/screenshots/dark-mode.png)

## Run it

Static site, no build step:

```bash
git clone https://github.com/bradduy/hybridlens.git && cd hybridlens
python3 -m http.server 8000   # then open http://localhost:8000 in Chrome desktop
```

Without Firebase configured, OCR, rule-based redaction and copy/download still work.

### Requirements for on-device AI

Gemini Nano via the Prompt API needs **Chrome desktop** (Windows, macOS, Linux, or ChromeOS on Chromebook
Plus) with enough free disk space for the model. Open the app and press **Enable on-device AI** once to
download it. Other browsers get the rule engine, and ScreenGuard never sends raw screenshots to the cloud to
compensate.

### Set up Firebase (once)

1. Create a Firebase project → **AI Logic** → *Get started* → choose the **Gemini Developer API**.
2. Project settings → *Your apps* → add a **Web app**; copy its config into [`firebase-config.js`](firebase-config.js).
3. **App Check** → register the web app with **reCAPTCHA Enterprise** (Google Cloud Fraud Defense; the
   reCAPTCHA v3 Classic provider can no longer be registered). Create the key in the same Google Cloud project
   with your domains (for example `bradduy.github.io` and `localhost`), and put its *site* key in
   `firebase-config.js`. For local development you can add a debug token instead
   (App Check → *Manage debug tokens*).
4. Enforce App Check for Firebase AI Logic.

### Run the benchmark

Open `http://localhost:8000/bench/` in Chrome with Gemini Nano enabled, set the runs per screenshot (the
published results use 5) and press *Run benchmark*. The raw results appear as JSON on the page, in the same
format as [`bench/results.json`](bench/results.json).

## Project structure

```
index.html, style.css, app.js   UI: upload, canvas review, cloud view, ask, receipt
firebase-config.js              Firebase web config, App Check site key, cloud model name
js/
  ai.js       Firebase AI Logic: App Check, scanModel (ONLY_ON_DEVICE), askModel (PREFER_IN_CLOUD), prompts, schemas
  scan.js     Detection pipeline shared by the app and the benchmark
  detect.js   Rules, candidate extraction, locate-in-OCR, merging, redaction boxes
  ocr.js      Tesseract.js OCR in a Web Worker
  sample.js   Fictional sample screenshot
bench/        Benchmark page, 11 labelled cases, results
docs/         Screenshots used in this README
```

## Limitations and roadmap

Known limitations:

- **Gemini Nano is Chrome-desktop only.** Other browsers and mobile get the rule engine, which hides 46% of
  private items on the benchmark instead of 99.7%. Firefox and Safari are not yet tested.
- **Nano is non-deterministic** and over-redacts (17% of must-keep text on the benchmark), which is why review
  is built in.
- **OCR limits:** very small, blurry or stylized text can be misread, and images inside the screenshot are not
  analysed (faces, signatures, QR codes).
- **Scan time** is 10 to 30 s on a laptop, fine for a deliberate share but too slow for every paste.

Next:

1. **Chrome extension** that intercepts screenshot pastes into AI chat sites and redacts them before upload.
2. **Team policies** distributed with Firebase Remote Config, such as "always hide customer names".
3. **Android** with Gemini Nano through the same Firebase AI Logic hybrid SDK.
4. Visual detectors for faces, QR codes and signatures, plus PDF support.

## Tech

Firebase AI Logic (hybrid inference, App Check with reCAPTCHA Enterprise) · Gemini Nano (Chrome Prompt API) ·
Gemini in the cloud · Tesseract.js 6 (WebAssembly OCR) · vanilla HTML/CSS/JS, zero build · GitHub Pages.

## License

[Apache-2.0](LICENSE)

## Author

Duy Tran Thanh, Senior AI Engineer, Hanoi, Vietnam. Solo entry for #BuildHybridAI.
