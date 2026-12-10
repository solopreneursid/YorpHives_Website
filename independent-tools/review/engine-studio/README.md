# Original Engine Studio preview

The image search/scoring, CSV parser and cleanup, page geometry, and binary PDF writing are YorpHives code. Image decode and export use the browser’s existing codecs. The PDF writer accepts only local, browser-encoded JPEG frames and cannot import existing PDFs. CSV starts from bounded UTF-8 text and safely quotes/sanitizes spreadsheet export; it is not an Excel workbook engine.

All four workflows use a local Web Worker. The frontend keeps object URLs in memory and revokes them on reset. The site sends no files to a server. Document Scanner uses original outline estimation, editable corners, perspective correction and local thresholding. It produces PNG or a one-page image PDF; it does not run OCR. Existing advanced engines in qualification, licenses, noindex, and production gates are unchanged.

Run the algorithm suite with `node --test engine-studio/engines.test.mjs` from the review directory. Build and serve the normal gated preview, then run `NODE_PATH=... node engine-studio/engine-browser.test.cjs` against it. The browser checks use synthetic inputs and verify actual downloads, alpha, page order/orientation, CSV export protections, mobile layout and no outbound transfer.

The private preview’s Engine Sources page discloses the remaining bundled runtime families. The build fails if retired vendor assets return or the mixed preview is mislabeled first-party-only. Standard browser drawing and codec APIs are allowed; copied implementation code and external processing are not an acceptable basis for a first-party label. Any licenses for still-shipped code stay with that code.
