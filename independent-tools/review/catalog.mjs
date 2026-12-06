export const catalog=[
  [
    "image-compress",
    "Compress image",
    "Image",
    "image",
    "",
    "Reduce file size using a target KB or quality setting."
  ],
  [
    "image-convert",
    "Convert image",
    "Image",
    "image",
    "",
    "Convert JPEG, PNG or WebP and resize."
  ],
  [
    "pdf-merge",
    "Merge PDFs",
    "PDF",
    "pdf",
    "merge",
    "Combine multiple documents in selected order."
  ],
  [
    "pdf-select",
    "Extract or reorder PDF",
    "PDF",
    "pdf",
    "select",
    "Choose pages in any order."
  ],
  [
    "pdf-rotate",
    "Rotate PDF",
    "PDF",
    "pdf",
    "rotate",
    "Rotate selected pages."
  ],
  [
    "pdf-optimize",
    "Optimize PDF",
    "PDF",
    "pdf",
    "optimize",
    "Structural optimization without image recompression."
  ],
  [
    "pdf-number",
    "PDF page numbers",
    "PDF",
    "edit",
    "number",
    "Add page numbers."
  ],
  [
    "pdf-watermark",
    "PDF watermark",
    "PDF",
    "edit",
    "watermark",
    "Add a text watermark."
  ],
  [
    "pdf-metadata",
    "Clear common PDF metadata",
    "PDF",
    "edit",
    "metadata",
    "Clear basic fields, not full sanitization."
  ],
  [
    "csv-json",
    "CSV to JSON",
    "Data",
    "data",
    "csv-json",
    "Convert structured CSV data to JSON."
  ],
  [
    "csv-xlsx",
    "CSV to Excel",
    "Office",
    "data",
    "csv-xlsx",
    "Create a text-cell XLSX workbook."
  ],
  [
    "text-docx",
    "Text to Word",
    "Office",
    "data",
    "text-docx",
    "Create a DOCX from UTF-8 text."
  ],
  [
    "docx-content-pdf",
    "Word text to PDF",
    "Office",
    "office-pdf",
    "docx-content-pdf",
    "Extract printable ASCII text, not layout."
  ],
  [
    "xlsx-content-pdf",
    "Excel cells to PDF",
    "Office",
    "office-pdf",
    "xlsx-content-pdf",
    "Export cached printable ASCII cell values, not layout."
  ],
  [
    "sha256",
    "File SHA-256",
    "Files",
    "data",
    "sha256",
    "Calculate file integrity hash."
  ],
  [
    "zip",
    "Create ZIP",
    "Files",
    "data",
    "zip",
    "Compress one file into ZIP."
  ],
  [
    "zip-inspect",
    "Inspect ZIP",
    "Files",
    "data",
    "zip-inspect",
    "List file names and sizes without extraction."
  ],
  [
    "still-video",
    "Image to VP8 video",
    "Media",
    "media",
    "",
    "Create a short IVF video in a compatible browser."
  ]
,["json-csv","JSON to CSV","Data","data","json-csv","Flatten nested JSON and neutralize spreadsheet formulas."],["json-format","Format JSON","Data","data","json-format","Validate and format JSON with sorted keys."],["url-decode","Decode URL text","Data","data","url-decode","Decode strict percent-encoded UTF-8."],["image-smart","Quality-aware image compression","Image","image","smart","Select the smallest native encoding meeting measured quality thresholds."]
,["pdf-remove-pages","Delete PDF pages","PDF","studio","pdf-remove-pages","Remove selected pages, preserving the remaining page order."],
["pdf-page-counter","Count PDF pages","PDF","studio","pdf-page-counter","Read the page count of an unencrypted PDF."],
["pdf-flatten","Flatten PDF forms","PDF","studio","pdf-flatten","Flatten supported interactive form fields."],
["images-to-pdf","Images to PDF","PDF","studio","images-to-pdf","Combine JPEG, PNG and WebP images into a PDF."],
["batch-image-converter","Batch image conversion","Image","studio","batch-image-converter","Convert multiple images and download a ZIP."],
["file-format-inspector","Inspect file format","Files","studio","file-format-inspector","Identify supported file signatures; not malware scanning."],
["batch-file-renamer","Rename files in batch","Files","studio","batch-file-renamer","Create sequentially named copies in a ZIP."],
["duplicate-file-finder","Find duplicate files","Files","studio","duplicate-file-finder","Match SHA-256 and verify identical bytes."],
["batch-find-replace","Batch text replacement","Files","studio","batch-find-replace","Replace literal text across selected UTF-8 files."],
["csv-cleaner","Clean CSV","Data","studio","csv-cleaner","Trim values, remove blank and duplicate rows, neutralize formula prefixes."],
["csv-column-extractor","Extract CSV columns","Data","studio","csv-column-extractor","Choose columns by number and order."],
["word-counter","Count words and characters","Text","studio","word-counter","Count whitespace-delimited words, Unicode code points and lines."],
["case-converter","Convert text case","Text","studio","case-converter","Convert UTF-8 text to uppercase or lowercase."],
["text-find-replace","Find and replace text","Text","studio","text-find-replace","Literal case-sensitive replacement in UTF-8 text."]
];
export const pending=[
  [
    "Specialized image codecs",
    "Embedded codec notices and binary provenance"
  ],
  [
    "QPDF encryption and advanced compression",
    "WASM build provenance and license review"
  ],
  [
    "OCR and searchable PDF",
    "OCR model and native component notices"
  ],
  [
    "Document scanner",
    "OpenCV binary provenance"
  ],
  [
    "AI background remover",
    "ONNX runtime third-party notices"
  ],
  [
    "JSON schema validation",
    "Separate worker policy and updated dependency review"
  ],
  [
    "Full Office-to-PDF",
    "Isolated native conversion runtime not hosted"
  ],
  [
    "FFmpeg media conversion",
    "Build license and asset delivery review"
  ]
];
