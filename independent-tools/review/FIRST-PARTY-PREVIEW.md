# First-party Free Tools preview

This is a smaller, owner-only review build. It does not replace the production YorpHives catalog. The previous preview is preserved in Git history. Do not use this artifact as a production migration: several historical routes are deliberately absent.

- The release manifest contains no runtime packages or vendor modules. Browser APIs still supply image and media codecs, compression streams, cryptography, and file access. These are not YorpHives codec implementations.
- Clear QR images are decoded with original finder detection, format validation, data extraction, Reed–Solomon correction, and text parsing. Formats: Model 2 numeric, alphanumeric, and byte segments (UTF-8 or Latin-1); level M versions 1–26 and L/Q/H versions 1–6. No camera mode, claims for heavily distorted photos, or automatic code navigation.
- New PDFs use original image-page or text/vector writers. Existing PDF editing, image export, redaction, comparison and OCR are not offered; supported compression is documented below. Business documents use PDF's standard Courier fonts; Office conversion exports supported text and cached cells, not layout.
- Missing capabilities are absent from the workbench cards, search, file suggestions, related links, tool directory, offline asset inventory and processing layer. The Engine Sources page lists exclusions with no launch buttons. Old source and licenses are preserved outside the release in Git history/reference.
- QR specifications reference: [ISO/IEC 18004](https://www.iso.org/standard/18004). New PDF output follows the ISO 32000/PDF 1.x object and cross-reference model; independent validation uses Poppler.

## Reproduce

```sh
node --test qr-read.test.mjs qr-engine.test.mjs first-party.test.mjs owned-packaging.test.mjs
node build.mjs
node review-release-gate.mjs ../review-dist
```

Integration test: in a QA-only environment, use Python with Pillow and qrcode to run `python3 owned-qa-fixtures.py <fixture-dir>`. Use your Playwright Chromium setup and serve the artifact locally with `python3 serve.py ../review-dist`. Run `OWNED_FIXTURES=<fixture-dir> node owned-preview-browser.test.cjs` (set `PW_CHROMIUM_PATH` for a system Chromium). Poppler verifies PDFs independently. QA packages and fixture data are not deployed.

## JellyKit-inspired workspaces

These private preview workflows use JellyKit as interaction reference only: [Batch Compressor](https://jellykit.site/tools/batch-compress/), [CSV Studio](https://jellykit.site/tools/csv-studio/), and [Audio Joiner](https://jellykit.site/tools/audio-joiner/). No library, source, branding or endpoint from JellyKit is shipped.

- **Batch Image Fit:** sequential, cancellable processing for JPG/PNG/WebP; original size/fidelity search and standard browser encoding. The ZIP always includes a byte-accurate JSON report. By default it includes only images at or below the individual target; an explicit option adds over-limit images in a separate folder. A preview shows the original and first included result.
- **CSV Reconcile:** independently detects delimiters; chooses a shared key; preserves leading zeros and original field text. The ZIP contains full added/removed rows, per-cell changes, conflicts, and a schema summary. Duplicate and blank keys do not get paired. Formula-like fields are escaped on CSV export.
- **WAV Audio Studio:** ordered clip editing and waveform preview with joined-timeline trim, cosine crossfades, end fades, PCM16 resampling, peak normalization, and optional profiled noise reduction. Mono/stereo PCM16 only; a join requires matching channel counts. Test-only independent Python verifies ZIP entries and WAV samples.

```sh
node --test engine-studio/workbench-tools.test.mjs engine-studio/engines.test.mjs pcm-wav.test.mjs
node build.mjs
# From another shell: python3 serve.py ../review-dist
node engine-studio/workbench-tools-browser.test.cjs
```

## PDF Studio: Compress PDF

Design reference: [ISO 32000-2 and its sponsored access](https://pdfa.org/sponsored-standards/), [PDF syntax errata](https://pdf-issues.pdfa.org/32000-2-2020/clause07.html), and [image semantics](https://pdf-issues.pdfa.org/32000-2-2020/clause08.html). This is original code, not a wrapper around a PDF library.

- **Lossless:** wraps eligible uncompressed page-content operators in Flate, without changing the decoded bytes.
- **Balanced / Smaller file:** also re-encode ordinary RGB JPEG image XObjects, after measuring decoded sample similarity. These modes are lossy for the changed images only; pages are never rasterized. Byte offsets and cross-references are rebuilt, including supported xref streams and compressed object entries. The preview refuses to export a larger result.
- **Scope:** single-revision unsigned, unencrypted PDFs up to 24 MiB, within the published object/pixel budgets. Signed or signable, encrypted, linearized, hybrid/incrementally saved, malformed, and some less common index/length layouts are rejected without repair. Photos with masks, color profiles, incompatible metadata, non-RGB color, or unsupported filters are left untouched. Does not sanitize an input PDF or remove its existing actions or links.

```sh
node --test engine-studio/pdf-compress.test.mjs
python3 engine-studio/pdf-qa-fixtures.py /tmp/pdf-fixtures
node build.mjs
# In a separate test shell, serve review-dist with serve.py and then:
PDF_QA=/tmp/pdf-fixtures node engine-studio/pdf-compress-browser.test.cjs
```

The independent integration check compares selectable text and image properties with Poppler, and page layout, links, outline, colors and exact lossless render with MuPDF. Pillow, ReportLab, MuPDF, Poppler and Playwright are test-only. They are absent from the delivered artifact.

## Six business workspaces

The owner-only preview exposes free results and complete downloads. Separate local workers lazily load an original engine only when the visitor uses it. Synthetic examples run without external accounts; their downloads are marked as samples and selecting real files cannot mix them with the example.

| Tool | Implemented scope |
| --- | --- |
| Shopify Payout Auditor | Compare one storefront’s Shopify payout CSV and one bank CSV (optional Shopify transaction detail); keeps source-record references and flags uncertain matches for review. No FX or account connection. |
| Google Shopping Feed Change Auditor | Compare a product feed’s earlier and later CSV/TSV snapshots; flag new/resolved issues with selected rules and structural GTIN check. No fetching product URLs, eligibility claims, or submission. |
| Chargeback Evidence Pack | Organize existing attachments and the user's factual timeline for manual review, with a reason-specific checklist. No deadline inference or processor submission; no attachment-content redaction. |
| Shipping Bill Auditor | Match supplied invoice and contract-rate CSVs under a documented schema; flag possible duplicates, charges, and optional weight-reference differences. No carrier-account integration or refund calculation. |
| Stock Reorder Planner | Budget- and case-pack-aware draft purchase list from historical sales and supplied stock, lead times and SKU costs. Estimates only; no forecasting guarantee or automatic orders. |
| Flooring Plan-to-Quote | Calibrate a raster floor plan, trace named regions or enter manual room dimensions, and estimate area, waste, boxes, and optional costs. No PDF rendering or survey certification. |

Verification: `node --test commercial/*.test.mjs`, `node build.mjs`, and `node commercial/suite-browser.test.cjs` against the local static build. The browser suite verifies actual downloads with independent Python CSV/ZIP readers, navigation, mobile, the synthetic-data boundary and network observations. No new runtime packages, paid APIs, production changes or tracking were introduced.
