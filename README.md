# TrustZero by PRIMEX

A browser-local scam scanner for messages, URLs, email text and screenshots. Results are guidance, not proof that a sender or link is safe. OCR runs locally in a Web Worker. TrustZero does not run a live breach search.

This sanitized snapshot is from development commit e587b69a8da1c2d7eda09de2266b3f31bb4a5505. It preserves the committed app and test source; it does not include development history, deployment credentials, or private review materials. This snapshot does not add a project license. Third-party notices are separate.

## Build locally

Use Node.js 24.22.3 (or another supported 24.x release) and pnpm 11.25.0. With the frozen lockfile:

~~~powershell
pnpm install --frozen-lockfile
$env:TRUSTZERO_REVIEW_BUILD = "spatial-r2"
pnpm run typecheck
pnpm run test
pnpm run build
node scripts/preview-spatial.mjs
~~~

Open http://127.0.0.1:4238/ on that computer. The selected build output is .tooling/dist-spatial-r2. On a POSIX shell export TRUSTZERO_REVIEW_BUILD=spatial-r2 instead of PowerShell's environment command. The reference asset hashes are from the reviewed Windows checkout; if rebuilding on another platform, verify the generated artifact and behavior separately.

## Synthetic browser checks

The optional tests require Microsoft Edge. With the same environment flag and completed build, run each separately:

~~~powershell
node tests/browser.mjs
node tests/account-exposure.browser.mjs
node tests/intelligence.browser.mjs
node tests/ocr-browser.mjs
node tests/spatial.browser.mjs
~~~

These checks use local synthetic fixtures; there are no account credentials or private baseline screenshots to set up.

## Cloudflare Pages staging

Copy the build contents into an empty staging directory. Add deploy/cloudflare-pages/_headers and deploy/cloudflare-pages/404.html at its root; also include THIRD_PARTY_NOTICES.txt and MPL-2.0-upstream.txt. Do not deploy this source directory. The exact page and worker CSPs are separate. The inert top-level 404 disables fallback to the index for unknown paths. Before public use verify real HTTPS response headers, strict page/worker policy, no index fallback, and synthetic OCR. See docs/OCR.md.

