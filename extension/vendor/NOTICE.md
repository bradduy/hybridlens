# Bundled third-party files

Bundled because Manifest V3 extensions can't load code from the network. Re-download with
`./extension/sync.sh --vendor`.

| File | Source | Version | License |
|---|---|---|---|
| `firebase/firebase-app.js`, `firebase/firebase-ai.js` | `https://www.gstatic.com/firebasejs/13.3.0/` (the import of `firebase-app.js` inside `firebase-ai.js` is rewritten to a relative path) | Firebase JS SDK 13.3.0 | Apache-2.0 |
| `tesseract/tesseract.esm.min.js`, `tesseract/worker.min.js` | `tesseract.js` on npm | 6.0.1 | Apache-2.0 |
| `tesseract/tesseract-core-simd-lstm.wasm.js` | `tesseract.js-core` on npm | 6.0.0 | Apache-2.0 |
| `lang/eng.traineddata.gz`, `lang/vie.traineddata.gz` | `@tesseract.js-data/eng` and `@tesseract.js-data/vie`, `4.0.0_best_int` | tessdata_best (integer) | Apache-2.0 |
