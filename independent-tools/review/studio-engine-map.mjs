// Original studio operation IDs to equivalent independent review tools.
// No fallback to cloned apps. Do not describe structural compression as full PDF compression.
export const mapped=Object.freeze({
 'pdf-merge':'pdf-merge','pdf-extract-pages':'pdf-select','pdf-rearrange-pages':'pdf-select','pdf-rotate-pages':'pdf-rotate','pdf-watermark':'pdf-watermark','pdf-page-numbers':'pdf-number','pdf-metadata-cleaner':'pdf-metadata','image-resizer':'image-convert','image-size-target':'image-compress','json-to-csv':'json-csv','csv-to-json':'csv-json','csv-file-to-xlsx':'csv-xlsx','zip-file-creator':'zip','zip-contents-viewer':'zip-inspect','file-sha256':'sha256','json-formatter':'json-format'
});
export const additions=Object.freeze({
 'compress-pdf':['pdf-optimize'],
 'convert-pdf':['docx-content-pdf','xlsx-content-pdf'],
 'compress-resize':['image-compress','image-smart'],
 'image-converter':['image-convert','still-video'],
 'text-toolkit':['text-docx','url-decode']
});
