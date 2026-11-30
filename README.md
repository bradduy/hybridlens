# HybridLens — Hybrid AI Image Understanding

**Private-by-default image understanding. On-device first, cloud only when it helps.**

Built for the [#BuildHybridAI Hackathon](https://firebasehybridaihackathon.devpost.com/) (Google × Firebase) on Devpost.

## The idea

Most AI image tools upload your photo to a server before they can say anything about it.
HybridLens flips that around with a **hybrid inference** pattern:

1. **On-device first.** A vision model (ViT-GPT2 image captioning) runs 100% in the browser
   via [Transformers.js](https://github.com/xenova/transformers.js) and WebAssembly.
   The image never leaves the device — it works offline, costs nothing per request,
   and keeps private photos private.
2. **Cloud when it helps.** If the user provides a Gemini API key, the *text caption only*
   (never the image) is sent to **Gemini 2.5 Flash** in the cloud, which expands it into a
   rich description, accessibility alt text, and tags.
3. **Graceful fallback.** Offline? No key? Cloud error? The on-device result stands on its
   own. The UI shows which route served the answer: `ON-DEVICE ONLY`,
   `HYBRID (DEVICE → CLOUD)`, or `ON-DEVICE (CLOUD FALLBACK)`.

## Why hybrid?

| Concern | On-device | Cloud | HybridLens |
|---|---|---|---|
| Privacy | ✅ image stays local | ❌ image uploaded | ✅ only text goes to cloud, opt-in |
| Offline | ✅ | ❌ | ✅ falls back to on-device |
| Cost per request | ✅ ~0 | ❌ per-call | ✅ cloud only for enhancement |
| Output richness | basic caption | rich | rich when available, solid when not |
| Latency | fast after load | network-bound | best of both |

## Run it

It's a static web app — no build step, no server, no keys in the repo.

- **Live demo:** GitHub Pages link in the Devpost submission.
- **Locally:** `python3 -m http.server 8000` in this folder, then open `http://localhost:8000`.
  (A local server is required — ES modules and model loading don't work from `file://`.)

First run downloads the on-device model (~230 MB) from the Hugging Face CDN and caches it
in the browser; later runs are instant and fully offline-capable.

To try the cloud step, get a free Gemini API key from
[Google AI Studio](https://aistudio.google.com/apikey) and paste it into the app.
The key is kept only in the page's memory — it is never committed, stored, or sent anywhere
except the Gemini API call itself.

## Tech

- Transformers.js 2.17 (`Xenova/vit-gpt2-image-captioning`) — on-device inference, WASM
- Gemini 2.5 Flash via the Gemini REST API — cloud enhancement
- Vanilla HTML/CSS/JS — zero build, zero dependencies to install

## Author

Duy Tran Thanh — Senior AI Engineer (LLM systems, RAG, multi-agent platforms), Hanoi, Vietnam.
Solo entry for #BuildHybridAI.
