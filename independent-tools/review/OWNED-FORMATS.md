# First-party format replacements

Production tool source is independently written. Public format specifications and separately installed readers validate conformance, not application code ancestry. No third-party reader used in QA is shipped by this release.

| Engine | Reference | Verified compatibility |
|---|---|---|
| ZIP container and CRC | [PKWARE ZIP reference](https://www.loc.gov/preservation/digital/formats/fdd/fdd000362.shtml), [WHATWG Compression](https://compression.spec.whatwg.org/) | Standard ZIP reader validates headers, CRC, UTF-8 names and extracted file contents. Browser conversion covers ZIP, TAR and TAR.GZ. The browser supplies raw Deflate; incompressible or unsupported streams are stored instead. |
| DOCX and XLSX | [ECMA-376](https://ecma-international.org/publications-and-standards/standards/ecma-376/) | Independent Word and workbook readers open the exact bytes. Plain-text paragraphs, tabs, Unicode, whitespace and text-cell formulas are preserved within the supported scope. |
| CODE128, CODE39, EAN-13 | ISO/IEC 15417 and ISO/IEC 16388, [GS1 specifications](https://ref.gs1.org/standards/genspecs/) | Independent barcode reader decodes the PNG output for all three formats. Fixtures include the full supported CODE39 alphabet and 95 printable ASCII characters in CODE128. |

| QR Code generation | ISO/IEC 18004 Model 2, medium correction | An independent reader decoded supplied URLs, Unicode, whitespace and full-size 1,000-byte QR images. The QR reader in the toolkit remains separate. |

Run `node --test owned-packaging.test.mjs barcode-write.test.mjs qr-engine.test.mjs` after checkout. With the review build served, run `universal.test.cjs` and `barcode-browser.test.cjs` in Playwright. The browser test can emit actual barcode PNG fixtures using `BARCODE_QA`, for verification with an independent decoder.

This does not remove the general PDF library or QR reader. Advanced OCR/media stay outside the private review release. Do not mark the entire toolkit first-party until those gaps are resolved and the emitted build proves it.
