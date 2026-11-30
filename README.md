# ScreenGuard — the privacy firewall for the AI-agent era

**An AI on your device hides what's private in a screenshot, so the cloud AI only ever sees what it needs.**

Built for the [#BuildHybridAI Hackathon](https://firebasehybridaihackathon.devpost.com/) (Google × Firebase) ·
Platform: **Web (Chrome desktop)** · AI: **Firebase AI Logic hybrid inference** (Gemini Nano on-device + Gemini in the cloud)

- Live demo: https://bradduy.github.io/hybridlens/
- License: Apache-2.0

## The problem

Screenshots are now the main way people *and* AI agents show a screen to a cloud model, and they
capture far more than the task needs:

- **PixelLeak (Sep 2026):** AI coding agents pushed 13,000+ internal screenshots from 300+ companies
  to public GitHub repos, including customer billing records — unnoticed by security teams
  ([Help Net Security](https://www.helpnetsecurity.com/2026/09/30/ai-coding-agents-github-screenshot-leak/)).
- **Shadow AI:** images are the second most common data type in uploads to generative-AI tools
  flagged by DLP (Verizon DBIR 2026, via [The Register](https://www.theregister.com/ai-ml/2026/05/19/shadow-ai-surges-in-the-workplace/5242868));
  the average organization sees ~223 sensitive-data-to-AI incidents per month
  ([Netskope via TechRadar](https://www.techradar.com/pro/security/average-organization-now-reporting-over-200-genai-related-data-policy-violations-each-month)).
- **Everyone does it:** 1 in 5 Americans say they've accidentally shared a screenshot containing
  private information ([Smallpdf survey](https://smallpdf.com/blog/screenshotted-to-death)).

Regex-based redaction tools catch emails and card numbers but not *context*: a customer's name in a
billing table, a contract price, an internal codename. A cloud model could understand that context —
but sending the raw screenshot to the cloud to decide what's private defeats the purpose.

## The idea: on-device AI as the gatekeeper, cloud AI as the power tool

This is the split hybrid inference was made for:

| Step | Where it runs | Firebase AI Logic mode | Why |
|---|---|---|---|
| Read the text (OCR) | This tab (Tesseract.js, WebAssembly) | — | Raw pixels never leave the device |
| Decide what's private, using **your plain-language rules** | **Gemini Nano in Chrome** | `ONLY_ON_DEVICE` | Raw text never leaves the device. **No cloud fallback by design** — if Nano is unavailable, a local rule engine is used instead |
| Answer your question about the **redacted** image | **Gemini in the cloud** | `PREFER_IN_CLOUD` | Best quality for the real task; if offline or the cloud fails, the SDK falls back to Gemini Nano |

### Features

1. **Plain-language privacy rules, enforced on-device.** Write *"Hide customer names, prices and
   internal URLs"* — Gemini Nano applies it with structured JSON output (`responseConstraint`).
   Built-in rules always cover emails, phones, card numbers (Luhn-checked), IBANs, IDs, passwords,
   API keys/tokens (AWS, OpenAI/Stripe-style, GitHub, Google, Slack, JWT, Bearer), IPs and internal hosts.
2. **Hallucination-proof redaction.** Every item the model reports is matched back to OCR word boxes;
   anything that isn't actually in the image is dropped.
3. **Human in the loop.** Click a box to un-hide it, drag to hide anything else, and toggle
   *"Show exactly what the cloud will see"*.
4. **Ask the cloud — safely.** Send only the redacted image (re-encoded, metadata stripped) plus your
   question. A badge shows whether the answer came from the cloud or the on-device fallback.
5. **Privacy receipt.** After each request: what was sent (size, SHA-256), what was hidden, and what
   never left the device.
6. **Use it anywhere.** Copy or download the redacted image and paste it into any AI tool.

## Does it work? Benchmark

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
  review step (click a box to show or hide it) is part of the product, not an afterthought.
- **It errs on the side of hiding.** 17% of must-keep text was hidden by mistake: plan names ("Enterprise"),
  job titles and a bank name. The user can click to show them again.
- **Found by the benchmark and fixed:** Nano missed a chat message author ("Kevin Tran 10:45 AM") in 4 of 5
  runs, so a rule now covers chat headers. The baseline before that fix (10 screenshots, 98% hidden) is in
  [`bench/results-baseline.json`](bench/results-baseline.json); the team-chat screenshot was added afterwards to
  test other header formats.
- Two strings the OCR misread (a password and a function name) are excluded from the scores; the password was
  still hidden by the password rule.

## How Firebase AI Logic is used (code)

All AI calls go through the Firebase JS SDK (`firebase@13.3.0`) — see [`js/ai.js`](js/ai.js):

- `initializeApp` + `initializeAppCheck` (reCAPTCHA Enterprise, or a debug token for local dev) — App Check is required by Firebase AI Logic.
- `getAI(app, { backend: new GoogleAIBackend() })`
- Scan model: `getGenerativeModel(ai, { mode: InferenceMode.ONLY_ON_DEVICE, onDeviceParams: { createOptions, promptOptions: { responseConstraint } } })`,
  with `initializeDeviceModel()` triggered by the *Enable on-device AI* button to download Gemini Nano.
- Ask model: `getGenerativeModel(ai, { mode: InferenceMode.PREFER_IN_CLOUD, inCloudParams: { model } })`,
  called with the redacted image as `inlineData`; `response.inferenceSource` drives the route badge and receipt.

## Run it

Static site, no build step.

```bash
python3 -m http.server 8000   # then open http://localhost:8000 in Chrome desktop
```

Without Firebase configured, OCR + rule-based redaction + copy/download still work.

### Set up Firebase (once)

1. Create a Firebase project → **AI Logic** → *Get started* → choose the **Gemini Developer API**.
2. Project settings → *Your apps* → add a **Web app**; copy its config into [`firebase-config.js`](firebase-config.js).
3. **App Check** → register the web app with **reCAPTCHA Enterprise** (Google Cloud Fraud Defense; the
   reCAPTCHA v3 Classic provider can no longer be registered). Create the key in the same Google Cloud project
   with allowed domains `bradduy.github.io` and `localhost`, and put its *site* key in `firebase-config.js`.
   For local development you can instead add a debug token in App Check → *Manage debug tokens*.
4. Enforce App Check for Firebase AI Logic.

### On-device AI requirements

Gemini Nano via the Prompt API needs **Chrome desktop** (Windows, macOS, Linux, ChromeOS on
Chromebook Plus) with enough free disk space for the model. Open the app and press
**Enable on-device AI** once to download it. On other browsers ScreenGuard keeps working with the
local rule engine — it never sends raw screenshots to the cloud to compensate.

## Tech

Firebase AI Logic (hybrid inference, App Check) · Gemini Nano (Chrome Prompt API) · Gemini (cloud) ·
Tesseract.js 6 (WebAssembly OCR) · vanilla HTML/CSS/JS, zero build.

## Author

Duy Tran Thanh — Senior AI Engineer, Hanoi, Vietnam. Solo entry for #BuildHybridAI.
