// Original studio operation IDs to equivalent independent review tools.
// No fallback to cloned apps. Do not describe structural compression as full PDF compression.
export const mapped=Object.freeze({
 "svg-to-png":"svg-to-png","qr-code-scanner":"qr-code-scanner","barcode-generator":"barcode-generator",
 "pdf-visual-signature":"pdf-visual-signature","pdf-form-filler":"pdf-form-filler","image-cropper":"image-cropper","image-rotate-flip":"image-rotate-flip","image-watermark":"image-watermark","image-metadata-cleaner":"image-metadata-cleaner","image-privacy-redactor":"image-privacy-redactor","passport-photo-maker":"passport-photo-maker","image-publishing-pack":"image-publishing-pack","xlsx-file-to-csv":"xlsx-file-to-csv","xlsx-file-to-json":"xlsx-file-to-json","spreadsheet-merger":"spreadsheet-merger","zip-extractor":"zip-extractor","invoice-generator":"invoice-generator","quotation-generator":"quotation-generator","certificate-generator":"certificate-generator","business-proposal-generator":"business-proposal-generator","text-diff":"text-diff","regex-tester":"regex-tester","qr-code-generator":"qr-code-generator",
 "pdf-remove-pages":"pdf-remove-pages","pdf-page-counter":"pdf-page-counter","pdf-flatten":"pdf-flatten","images-to-pdf":"images-to-pdf","batch-image-converter":"batch-image-converter","file-format-inspector":"file-format-inspector","batch-file-renamer":"batch-file-renamer","duplicate-file-finder":"duplicate-file-finder","batch-find-replace":"batch-find-replace","csv-cleaner":"csv-cleaner","csv-column-extractor":"csv-column-extractor","word-counter":"word-counter","case-converter":"case-converter","text-find-replace":"text-find-replace",
 'pdf-merge':'pdf-merge','pdf-extract-pages':'pdf-select','pdf-rearrange-pages':'pdf-select','pdf-rotate-pages':'pdf-rotate','pdf-watermark':'pdf-watermark','pdf-page-numbers':'pdf-number','pdf-metadata-cleaner':'pdf-metadata','image-resizer':'image-convert','image-size-target':'image-compress','json-to-csv':'json-csv','csv-to-json':'csv-json','csv-file-to-xlsx':'csv-xlsx','zip-file-creator':'zip','zip-contents-viewer':'zip-inspect','file-sha256':'sha256','json-formatter':'json-format'
});
export const additions=Object.freeze({
 'compress-pdf':['pdf-optimize'],
 'convert-pdf':['docx-content-pdf','xlsx-content-pdf'],
 'compress-resize':['image-compress','image-smart'],
 'image-converter':['image-convert','still-video'],
 'text-toolkit':['text-docx','url-decode']
});

// These original operations are implemented in the internal qualification workspace only.
export const qualificationOnly=Object.freeze({
 'pdf-compressor':'QPDF quality-checked compression',
 'pdf-to-images':'PDF.js page rendering',
 'pdf-to-text':'PDF.js text extraction',
 'document-scanner':'OpenCV scan engine',
 'scanned-pdf-to-searchable-pdf':'Tesseract searchable PDF',
 'pdf-redaction':'PDF.js raster redaction',
 'pdf-compare':'PDF.js visual comparison',
 'heic-to-jpg':'heic-to/libheif decoder',
 'image-ocr':'Tesseract OCR text',
 'ai-background-remover':'ONNX U2-Net / MODNet'
});
