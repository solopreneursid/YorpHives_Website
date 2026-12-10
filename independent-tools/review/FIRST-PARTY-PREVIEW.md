# First-party Free Tools preview

This is a smaller, owner-only review build. It does not replace the production YorpHives catalog. The previous preview is preserved in Git history. Do not use this artifact as a production migration: several historical routes are deliberately absent.

- The release manifest contains no runtime packages or vendor modules. Browser APIs still supply image and media codecs, compression streams, cryptography, and file access. These are not YorpHives codec implementations.
- Clear QR images are decoded with original finder detection, format validation, data extraction, Reed–Solomon correction, and text parsing. Formats: Model 2 numeric, alphanumeric, and byte segments (UTF-8 or Latin-1); level M versions 1–26 and L/Q/H versions 1–6. No camera mode, claims for heavily distorted photos, or automatic code navigation.
- New PDFs use original image-page or text/vector writers. Existing PDFs are not edited, rendered to images, compressed, redacted, compared, or OCRed. Business documents use PDF's standard Courier fonts; Office conversion exports supported text and cached cells, not layout.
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
