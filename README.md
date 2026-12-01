# ScreenGuard

**Hide what's private before AI sees your screenshot.**
Gemini Nano on your device blacks out names, keys, account numbers and anything your own rules say, so the
cloud AI only ever receives the redacted copy.

[![Live demo](https://img.shields.io/badge/live%20demo-bradduy.github.io%2Fhybridlens-18181b)](https://bradduy.github.io/hybridlens/)
[![Demo video](https://img.shields.io/badge/demo%20video-YouTube%202%3A35-red)](https://youtu.be/BBnfj_aVgmA)
[![Firebase AI Logic](https://img.shields.io/badge/Firebase%20AI%20Logic-hybrid%20inference-ffa000)](https://firebase.google.com/docs/ai-logic)
[![License: Apache-2.0](https://img.shields.io/badge/license-Apache--2.0-blue)](LICENSE)

Built for the [#BuildHybridAI Hackathon](https://firebasehybridaihackathon.devpost.com/) (Google × Firebase), Web / Chrome track.

[![ScreenGuard demo video on YouTube](https://img.youtube.com/vi/BBnfj_aVgmA/maxresdefault.jpg)](https://youtu.be/BBnfj_aVgmA)

| | |
|---|---|
| **99.7%** of private items hidden with Gemini Nano, vs **46%** for rules alone | [benchmark](#benchmark), 11 labelled screenshots × 5 runs |
| **0 bytes** of raw screenshot or OCR text sent to the cloud | scanning is `ONLY_ON_DEVICE`, no cloud fallback |
| **~3 s** cloud answer, **still works offline** | `PREFER_IN_CLOUD`, falls back to Gemini Nano |
| **0** servers, accounts or databases | static site plus a Chrome extension |

## Why

A screenshot taken to ask about one error also captures the customer, the card number and the API key next to
it. Regex catches emails and cards but not a name in a billing table or a contract price. Asking a cloud model
what to hide means sending it the raw screenshot, the very leak you wanted to avoid.

ScreenGuard flips hybrid AI around: the **on-device model is the gatekeeper**, the **cloud model only sees what
the gatekeeper lets through**.

## How it works

1. **Scan on the device.** Paste a screenshot, optionally add rules in plain English (*"also hide customer
   names and prices"*). OCR, 17 regex rules and Gemini Nano mark what to hide; each box says whether a **Rule**
   or **Gemini Nano** caught it.
2. **Review.** Click a box to show it, drag to hide more. **Cloud view** shows exactly what will be sent.
3. **Ask.** Only the redacted PNG goes to Gemini in the cloud. Offline, the same question is answered by Nano.
   A privacy receipt lists what was sent and what never left the device.

![Scan results: private items boxed, each tagged Rule or Gemini Nano](docs/screenshots/scan-review.png)

## Architecture

<img src="docs/architecture.svg" alt="ScreenGuard architecture: OCR, rule engine and Gemini Nano run on the device; after human review only the redacted PNG goes to Gemini in the cloud, with an on-device fallback and a privacy receipt" width="100%">

| Job | Model | Firebase AI Logic mode | Fallback |
|---|---|---|---|
| Decide what's private | Gemini Nano | `ONLY_ON_DEVICE` | Rules only, **never the cloud** |
| Answer about the redacted image | `gemini-3.5-flash-lite` | `PREFER_IN_CLOUD` | Gemini Nano |

Key choices: rules first so cards and keys never depend on the model; two small focused Nano prompts with JSON
Schema output; every item must be found again in the OCR words, so a hallucination gets no box; each scan step
checks `inferenceSource` and discards anything not run on the device.

## Benchmark

[`bench/`](bench/) runs the app's real pipeline on 11 fictional, labelled screenshots (support chat, billing,
terminal log, HR sheet, bank transfer, Vietnamese chat…), Nano 5 runs each.

| Detector | Private items hidden | Names | Customers | Harmless text hidden | Median time |
|---|---|---|---|---|---|
| Rules only | **46%** (31/68) | 13% | 0% | 0% | <0.1 s |
| Rules + Gemini Nano | **99.7%** (339/340) | 99% | 100% | 17% | 9.6 s |

Chrome 158, Apple-silicon MacBook, Nov 30 2026. Raw data in [`bench/results.json`](bench/results.json). Nano
over-redacts a little, which is why review is part of the product.

## Chrome extension (beta)

[`extension/`](extension/) holds back any screenshot you paste, drop or attach in ChatGPT, Gemini, Claude,
Copilot, Perplexity and other AI chats, opens a review window, and inserts only the redacted copy. It uses
Gemini Nano on the device only and makes no network requests. Install: run `./extension/sync.sh --vendor`, then
`chrome://extensions` → Developer mode → **Load unpacked** → select `extension/`. Details in [`extension/README.md`](extension/README.md).

## Run the web app

```bash
git clone https://github.com/bradduy/hybridlens.git && cd hybridlens
python3 -m http.server 8000   # open http://localhost:8000 in Chrome desktop
```

Gemini Nano needs Chrome desktop 138+; press **Enable on-device AI** once. Without it, or without Firebase,
the rules, review and copy/download still work. For the cloud answer, add your Firebase web config and a
reCAPTCHA Enterprise App Check key to [`firebase-config.js`](firebase-config.js) and enforce App Check for AI Logic.

```
app.js, index.html, style.css   web app UI
js/        ai.js (Firebase AI Logic), scan.js (pipeline), detect.js (rules), ocr.js (Tesseract)
bench/     benchmark: 11 labelled cases and results
extension/ Chrome extension (shares js/ via sync.sh)
```

## Limits and next

- Gemini Nano is Chrome-desktop only; elsewhere the rules hide 46% instead of 99.7%.
- OCR misses tiny or stylized text; faces, signatures and QR codes are not detected yet.
- A scan takes 10 to 30 s on a laptop.
- Next: team policies via Firebase Remote Config, Android with the same hybrid SDK, visual detectors.

## License and author

[Apache-2.0](LICENSE). Duy Tran Thanh, Senior AI Engineer, Hanoi. Solo entry for #BuildHybridAI.
