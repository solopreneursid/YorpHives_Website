// Single source of truth for internal advanced routes. Do not import from public runtime.
export const advancedRoutes=Object.freeze({
 'pdf-compressor':{form:'advanced-pdf',operation:'qpdf-verified',title:'Compress PDF with quality checks',description:'Try image recompression; retain the original if fidelity or size checks fail. Up to 12 pages.'},
 'pdf-to-images':{form:'pdf-export',operation:'pdf-to-images',title:'PDF to images',description:'Render up to 12 pages to PNG images in a ZIP.'},
 'pdf-to-text':{form:'pdf-export',operation:'pdf-to-text',title:'PDF to text',description:'Extract selectable digital text from up to 12 pages. Scans need OCR.'},
 'document-scanner':{form:'scanner',title:'Document scanner',description:'Correct perspective and uneven lighting. Automatic detection or manual corner fallback.'},
 'scanned-pdf-to-searchable-pdf':{form:'documents',operation:'ocr-mixed',title:'Make PDF searchable',description:'English OCR for scanned pages; copies digital-text pages. Review recognition and layout.'},
 'pdf-redaction':{form:'pdf-export',operation:'pdf-redaction',title:'Redact PDF',description:'Replace selected regions with black pixels. All output pages are rasterized; review every region.'},
 'pdf-compare':{form:'pdf-export',operation:'pdf-compare',title:'Compare PDFs',description:'Render two PDFs and export visual differences. Up to four matching-size pages.'},
 'heic-to-jpg':{form:'heic',title:'HEIC to JPG',description:'Decode HEIC using the pinned local decoder. Test copies only; up to 8 MB.'},
 'image-ocr':{form:'documents',operation:'ocr-text',title:'Image to text',description:'Recognize English text in a JPEG, PNG or WebP image.'},
 'ai-background-remover':{form:'background',title:'Remove image background',description:'Choose general objects or portrait matting. Local ONNX inference.'}
});
