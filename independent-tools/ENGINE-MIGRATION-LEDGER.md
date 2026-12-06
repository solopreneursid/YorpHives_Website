# Original operation migration ledger
The source of truth is original-ui/freemium-preview/studios.json: 34 cards, 7 groups, 63 operation IDs. The build now rejects any original operation without either an independent review route or an explicit internal qualification engine.
- 53 original operation IDs map to 52 distinct review tools (extraction and reordering share one tool). Seven other previously integrated operations bring the review catalog to 59 tools.
- Ten original operations have implementations in the internal qualification environment, not in the hosted review release. They remain non-clickable in the customer preview until distribution and regression gates pass.
- HEIC uses the exact previous heic-to 1.5.2 package lock entry, LGPL-3.0; preserve source and relinking obligations. Generated fixture test is required. No public decoder bundle until licensing and security review.
- The public review still uses browser-native encoders and the Pica source resampler; specialized codec binaries remain internal. No claim of parity with proprietary commercial tools.
- PDF comparison and raster redaction reuse first-party code, replacing JSZip with qualified fflate and JPEG redaction export with lossless PNG. Redaction changes page representation; not semantic PDF editing.
- No modification to live site or original cloned preview. No paid hosting, advertising or checkout activation. Individual tool forms still require UX parity work; this migration preserves the 34-card directory.
