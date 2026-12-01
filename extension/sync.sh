#!/bin/sh
# Copy the web app's detection pipeline into the extension, so both run the same code.
# Run after changing js/ai.js, js/scan.js, js/detect.js, js/ocr.js or firebase-config.js.
#   ./sync.sh            copy the shared modules
#   ./sync.sh --vendor   also re-download the bundled third-party files
set -e
cd "$(dirname "$0")"

cp ../js/ai.js ../js/scan.js ../js/detect.js ../js/ocr.js lib/
cp ../firebase-config.js .
echo "Copied shared modules into extension/lib/"

if [ "$1" = "--vendor" ]; then
  mkdir -p vendor/firebase vendor/tesseract vendor/lang
  get() { curl -sSLf -o "$1" "$2"; echo "  $1"; }
  get vendor/firebase/firebase-app.js https://www.gstatic.com/firebasejs/13.3.0/firebase-app.js
  get vendor/firebase/firebase-ai.js https://www.gstatic.com/firebasejs/13.3.0/firebase-ai.js
  # firebase-ai imports firebase-app by absolute URL; point it at the bundled copy.
  sed -i.bak 's#from"https://www.gstatic.com/firebasejs/13.3.0/firebase-app.js"#from"./firebase-app.js"#' vendor/firebase/firebase-ai.js
  rm -f vendor/firebase/firebase-ai.js.bak
  get vendor/tesseract/tesseract.esm.min.js https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/tesseract.esm.min.js
  get vendor/tesseract/worker.min.js https://cdn.jsdelivr.net/npm/tesseract.js@6.0.1/dist/worker.min.js
  get vendor/tesseract/tesseract-core-simd-lstm.wasm.js https://cdn.jsdelivr.net/npm/tesseract.js-core@6.0.0/tesseract-core-simd-lstm.wasm.js
  get vendor/lang/eng.traineddata.gz https://cdn.jsdelivr.net/npm/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz
  get vendor/lang/vie.traineddata.gz https://cdn.jsdelivr.net/npm/@tesseract.js-data/vie/4.0.0_best_int/vie.traineddata.gz
  echo "Downloaded vendor files"
fi
