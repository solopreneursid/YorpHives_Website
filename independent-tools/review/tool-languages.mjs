// Stable tool identifiers remain language-independent; translations never alter routes.
const rows=[
 [
  "image-compress",
  "छवि संपीड़ित करें",
  "Comprimir imagen"
 ],
 [
  "image-convert",
  "छवि का प्रारूप बदलें",
  "Convertir imagen"
 ],
 [
  "pdf-merge",
  "PDF जोड़ें",
  "Combinar PDF"
 ],
 [
  "pdf-select",
  "PDF पृष्ठ निकालें या क्रम बदलें",
  "Extraer o reordenar PDF"
 ],
 [
  "pdf-rotate",
  "PDF घुमाएँ",
  "Girar PDF"
 ],
 [
  "pdf-optimize",
  "PDF अनुकूलित करें",
  "Optimizar PDF"
 ],
 [
  "pdf-number",
  "PDF पृष्ठ संख्या",
  "Numerar páginas PDF"
 ],
 [
  "pdf-watermark",
  "PDF वॉटरमार्क",
  "Marca de agua PDF"
 ],
 [
  "pdf-metadata",
  "सामान्य PDF मेटाडेटा साफ़ करें",
  "Borrar metadatos básicos de PDF"
 ],
 [
  "csv-json",
  "CSV से JSON",
  "CSV a JSON"
 ],
 [
  "csv-xlsx",
  "CSV से Excel",
  "CSV a Excel"
 ],
 [
  "text-docx",
  "टेक्स्ट से Word",
  "Texto a Word"
 ],
 [
  "docx-content-pdf",
  "Word टेक्स्ट से PDF",
  "Texto de Word a PDF"
 ],
 [
  "xlsx-content-pdf",
  "Excel सेल से PDF",
  "Celdas de Excel a PDF"
 ],
 [
  "sha256",
  "फ़ाइल SHA-256",
  "SHA-256 de archivo"
 ],
 [
  "zip",
  "ZIP बनाएँ",
  "Crear ZIP"
 ],
 [
  "zip-inspect",
  "ZIP की जाँच करें",
  "Inspeccionar ZIP"
 ],
 [
  "still-video",
  "छवि से VP8 वीडियो",
  "Imagen a vídeo VP8"
 ],
 [
  "json-csv",
  "JSON से CSV",
  "JSON a CSV"
 ],
 [
  "json-format",
  "JSON फ़ॉर्मैट करें",
  "Formatear JSON"
 ],
 [
  "url-decode",
  "URL टेक्स्ट डिकोड करें",
  "Decodificar texto URL"
 ],
 [
  "image-smart",
  "गुणवत्ता आधारित छवि संपीड़न",
  "Compresión de imagen según calidad"
 ],
 [
  "pdf-remove-pages",
  "PDF पृष्ठ हटाएँ",
  "Eliminar páginas PDF"
 ],
 [
  "pdf-page-counter",
  "PDF पृष्ठ गिनें",
  "Contar páginas PDF"
 ],
 [
  "pdf-flatten",
  "PDF फ़ॉर्म स्थिर करें",
  "Aplanar formularios PDF"
 ],
 [
  "images-to-pdf",
  "छवियों से PDF",
  "Imágenes a PDF"
 ],
 [
  "batch-image-converter",
  "एक साथ छवियाँ बदलें",
  "Conversión de imágenes por lotes"
 ],
 [
  "file-format-inspector",
  "फ़ाइल प्रारूप जाँचें",
  "Inspeccionar formato de archivo"
 ],
 [
  "batch-file-renamer",
  "एक साथ फ़ाइलों के नाम बदलें",
  "Renombrar archivos por lotes"
 ],
 [
  "duplicate-file-finder",
  "समान फ़ाइलें खोजें",
  "Buscar archivos duplicados"
 ],
 [
  "batch-find-replace",
  "एक साथ टेक्स्ट बदलें",
  "Reemplazar texto por lotes"
 ],
 [
  "csv-cleaner",
  "CSV साफ़ करें",
  "Limpiar CSV"
 ],
 [
  "csv-column-extractor",
  "CSV कॉलम निकालें",
  "Extraer columnas CSV"
 ],
 [
  "word-counter",
  "शब्द और अक्षर गिनें",
  "Contar palabras y caracteres"
 ],
 [
  "case-converter",
  "अक्षरों का केस बदलें",
  "Cambiar mayúsculas y minúsculas"
 ],
 [
  "text-find-replace",
  "टेक्स्ट खोजें और बदलें",
  "Buscar y reemplazar texto"
 ],
 [
  "pdf-visual-signature",
  "PDF में दृश्य हस्ताक्षर जोड़ें",
  "Añadir firma visual al PDF"
 ],
 [
  "pdf-form-filler",
  "PDF फ़ॉर्म भरें",
  "Rellenar formularios PDF"
 ],
 [
  "image-cropper",
  "छवि काटें",
  "Recortar imagen"
 ],
 [
  "image-rotate-flip",
  "छवि घुमाएँ या पलटें",
  "Girar o voltear imagen"
 ],
 [
  "image-watermark",
  "छवि में वॉटरमार्क जोड़ें",
  "Añadir marca de agua a imagen"
 ],
 [
  "image-metadata-cleaner",
  "छवि मेटाडेटा हटाएँ",
  "Eliminar metadatos de imagen"
 ],
 [
  "image-privacy-redactor",
  "छवि का क्षेत्र ढकें",
  "Ocultar región de imagen"
 ],
 [
  "passport-photo-maker",
  "पासपोर्ट फ़ोटो का आकार बदलें",
  "Ajustar tamaño de foto de pasaporte"
 ],
 [
  "image-publishing-pack",
  "छवि प्रकाशन पैक",
  "Paquete de imágenes para publicación"
 ],
 [
  "xlsx-file-to-csv",
  "Excel से CSV",
  "Excel a CSV"
 ],
 [
  "xlsx-file-to-json",
  "Excel से JSON",
  "Excel a JSON"
 ],
 [
  "spreadsheet-merger",
  "स्प्रेडशीट जोड़ें",
  "Combinar hojas de cálculo"
 ],
 [
  "zip-extractor",
  "ZIP से फ़ाइल निकालें",
  "Extraer entrada ZIP"
 ],
 [
  "invoice-generator",
  "चालान बनाएँ",
  "Generar factura"
 ],
 [
  "quotation-generator",
  "मूल्य प्रस्ताव बनाएँ",
  "Generar presupuesto"
 ],
 [
  "certificate-generator",
  "प्रमाणपत्र बनाएँ",
  "Generar certificado"
 ],
 [
  "business-proposal-generator",
  "व्यावसायिक प्रस्ताव बनाएँ",
  "Generar propuesta comercial"
 ],
 [
  "text-diff",
  "टेक्स्ट फ़ाइलों की तुलना करें",
  "Comparar archivos de texto"
 ],
 [
  "regex-tester",
  "रेगुलर एक्सप्रेशन जाँचें",
  "Probar expresión regular"
 ],
 [
  "qr-code-generator",
  "QR कोड बनाएँ",
  "Generar código QR"
 ],
 [
  "svg-to-png",
  "SVG से PNG",
  "SVG a PNG"
 ],
 [
  "qr-code-scanner",
  "QR कोड छवि स्कैन करें",
  "Escanear imagen de código QR"
 ],
 [
  "barcode-generator",
  "बारकोड बनाएँ",
  "Generar código de barras"
 ],
 [
  "converter",
  "फ़ाइल कन्वर्टर",
  "Convertidor de archivos"
 ],
 [
  "file-workflows",
  "फ़ाइल कार्यप्रवाह",
  "Flujos de archivos"
 ],
 [
  "pdf-workspace",
  "PDF कार्यक्षेत्र",
  "Espacio de trabajo PDF"
 ],
 [
  "photo-workspace",
  "फ़ोटो कार्यक्षेत्र",
  "Espacio de trabajo de fotos"
 ]
];
export const localizedTitles=Object.freeze(Object.fromEntries(rows.map(([id,hi,es])=>[id,Object.freeze({hi,es})])));
export function titleFor(t,lang){return localizedTitles[t.id]?.[lang]||t.title;}
export function currentLanguage(){try{const x=localStorage.getItem('yh-preview-language-v1');return ['en','hi','es'].includes(x)?x:'en';}catch{return 'en';}}
