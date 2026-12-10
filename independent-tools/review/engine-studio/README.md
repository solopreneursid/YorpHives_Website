# Original Engine Studio preview

The image search/scoring, CSV parser and cleanup, page geometry, and binary PDF writing are YorpHives code. Image decode and export use the browser’s existing codecs. The PDF writer accepts only local, browser-encoded JPEG frames and cannot import existing PDFs. CSV starts from bounded UTF-8 text and safely quotes/sanitizes spreadsheet export; it is not an Excel workbook engine.

All three workflows use a local Web Worker. The frontend keeps object URLs in memory and revokes them on reset. The site sends no files to a server. Existing advanced engines in qualification, licenses, noindex, and production gates are unchanged.

Run the algorithm suite with `node --test engine-studio/engines.test.mjs` from the review directory. Build and serve the normal gated preview, then run `NODE_PATH=... node engine-studio/engine-browser.test.cjs` against it. The browser checks use synthetic inputs and verify actual downloads, alpha, page order/orientation, CSV export protections, mobile layout and no outbound transfer.
