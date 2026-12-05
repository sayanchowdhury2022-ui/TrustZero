# Local English OCR

TrustZero pins Tesseract.js Core 6.1.2 and `@tesseract.js-data/eng` 1.0.0 with English model 4.0.0_best_int. The build verifies SHA-256 for the glue, original WASM, compressed and expanded language data, and the core license. It caps WASM maximum linear memory at 128 MiB, not total browser process memory. See scripts/ocr-assets.mjs and the emitted ocr/NOTICE.txt for original attribution and license text.

File processing is local. Manual entry works without starting OCR. The generated English worker needs the separate CSP with WASM permission, JavaScript MIME, and Cache-Control: no-store at the exact path /ocr/english.worker.js. The document itself must keep its stricter CSP. With an existing build, the synthetic check is node tests/ocr-browser.mjs.

