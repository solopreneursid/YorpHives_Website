# 2026-12-06 engine release evidence
- Advanced qualification audit run 47613653611: nine moderate findings (fflate, Ajv and ExcelJS transitive chain); no high/critical.
- Updated direct dependencies fflate 0.8.3 and Ajv 8.20.0, removed ExcelJS from browser qualification and reused first-party bounded text-cell OOXML writer.
- Qualification run 47630769919, job 146022567991: zero npm audit findings; 393 generated assets; real synthetic codec, encryption, OCR, OpenCV, ONNX, Office, ZIP, schema and WebCodecs checks passed.
- Review build run 47630578892: zero production npm audit findings, 32 assets, bundled package notices collected. Android Chromium completed all review tool tests. WebKit reported same-origin blob: download events; test corrected to distinguish local object URLs from network requests.
- Lockfiles recovered from the exact build logs and committed to this branch; future installations use npm ci. This does not guarantee absence of vulnerabilities or legal compliance in embedded binary code.
- Benchmark source: artifact 15972805951. Synthetic 800x220 text image: JPEG 5943 vs native 8946 bytes; WebP 3982 vs 4464; PNG 4319 vs 14242 (RGB MSE 0); AVIF 4408, native unsupported. Not direct commercial-product benchmarks.
- Qualification-only components remain excluded from the distributable review build pending build-specific legal/provenance checks. The review environment does not require any paid processing service. Physical mobile devices and full-fidelity Office conversion are not qualified for hosting.
