# ScreenGuard for Chrome

Checks every screenshot you paste, drop or attach in an AI chat (ChatGPT, Gemini, Claude, Copilot,
Perplexity, DeepSeek, Grok, Mistral, Poe, Meta AI, Google AI Studio) **before the site receives it**.
Gemini Nano on your device finds names, addresses, card numbers, keys and anything your own rules
say; you review the boxes, and only the redacted copy is pasted into the page.

## Install (unpacked)

1. Run `./extension/sync.sh --vendor` once. It downloads the Tesseract OCR engine, which is not stored in git.
2. Open `chrome://extensions` and turn on **Developer mode**.
3. Click **Load unpacked** and select this `extension/` folder.
4. Click the ScreenGuard icon. If it says *Gemini Nano not downloaded yet*, press **Download Gemini Nano**
   once. Without Gemini Nano, the built-in rules still run.

Needs Chrome desktop 138 or later. Gemini Nano runs on Windows, macOS, Linux and ChromeOS (Chromebook Plus).

## How it works

1. A content script on AI sites holds back an image the moment it is pasted, dropped or picked with a
   file dialog (capture phase, before the site's own handlers), and shows a status toast.
2. A ScreenGuard window opens next to the tab. It reads the text locally (Tesseract.js, WebAssembly),
   runs the rules, then Gemini Nano through Firebase AI Logic in `ONLY_ON_DEVICE` mode, with your
   privacy rules. This is the same pipeline as the web app ([`../js/scan.js`](../js/scan.js)).
3. You click boxes to show or hide them, or drag to hide more. **What *site* will see** previews the result.
4. **Paste redacted image** (<kbd>Enter</kbd>) puts the redacted PNG where the original was going.
   **Paste original** and **Cancel** (<kbd>Esc</kbd>) are always available. Closing the window cancels.

The toolbar popup turns checking on or off, holds your privacy rules, and opens **Redact a screenshot**
for anything else (copy or download the redacted copy).

## Privacy

- **The extension makes no network requests.** The OCR engine, language data and Firebase SDK are
  bundled, the UI uses system fonts, and the only model is Gemini Nano in Chrome.
- The original image goes from the page to the ScreenGuard window inside Chrome, and nowhere else.
- No cloud AI is called by the extension, so it needs no App Check token. The cloud AI is the chat site you
  paste into, and it only receives the redacted copy.
- Permissions: `storage` (on/off switch and your rules), `clipboardWrite` (copy the redacted image), and
  content scripts on the AI sites listed in [`manifest.json`](manifest.json) only.

## Development

The detection code is shared with the web app. `lib/ai.js`, `lib/scan.js`, `lib/detect.js`, `lib/ocr.js` and
`firebase-config.js` are copies; after changing them in the web app, run:

```bash
./extension/sync.sh            # copy the shared modules
./extension/sync.sh --vendor   # also re-download the bundled third-party files
```

`lib/firebase.js` and `lib/tesseract.js` are the extension's own versions of `js/firebase.js` and
`js/tesseract.js`: they load the bundled copies in `vendor/` instead of a CDN, because Manifest V3
extensions can't run remote code. See [`vendor/NOTICE.md`](vendor/NOTICE.md) for versions and licenses.

## Known limits

- Sites that read pasted images in an unusual way may ignore the re-inserted image. Use
  **Redact a screenshot** → **Copy redacted image** and paste again; ScreenGuard lets that paste through.
- Images inside rich content (for example a pasted document that contains pictures) are not checked.
- GIF, SVG and other non-photo formats pass through unchanged.
