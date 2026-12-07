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

const descriptions=[
 [
  "image-compress",
  "लक्ष्य KB या गुणवत्ता के अनुसार फ़ाइल का आकार घटाएँ।",
  "Reduce el tamaño mediante un objetivo en KB o un ajuste de calidad."
 ],
 [
  "image-convert",
  "JPEG, PNG या WebP बदलें और आकार समायोजित करें।",
  "Convierte JPEG, PNG o WebP y cambia sus dimensiones."
 ],
 [
  "pdf-merge",
  "चुने हुए क्रम में कई दस्तावेज़ जोड़ें।",
  "Combina varios documentos en el orden elegido."
 ],
 [
  "pdf-select",
  "पृष्ठों को किसी भी क्रम में चुनें।",
  "Selecciona páginas en cualquier orden."
 ],
 [
  "pdf-rotate",
  "चुने हुए पृष्ठ घुमाएँ।",
  "Gira las páginas seleccionadas."
 ],
 [
  "pdf-optimize",
  "छवियों को दोबारा संपीड़ित किए बिना संरचना अनुकूलित करें।",
  "Optimiza la estructura sin recomprimir imágenes."
 ],
 [
  "pdf-number",
  "पृष्ठ संख्या जोड़ें।",
  "Añade números de página."
 ],
 [
  "pdf-watermark",
  "टेक्स्ट वॉटरमार्क जोड़ें।",
  "Añade una marca de agua de texto."
 ],
 [
  "pdf-metadata",
  "सामान्य फ़ील्ड हटाएँ; यह पूर्ण डेटा सफ़ाई नहीं है।",
  "Borra campos básicos; no es un saneamiento completo."
 ],
 [
  "csv-json",
  "संरचित CSV डेटा को JSON में बदलें।",
  "Convierte datos CSV estructurados a JSON."
 ],
 [
  "csv-xlsx",
  "टेक्स्ट सेल वाली XLSX वर्कबुक बनाएँ।",
  "Crea un libro XLSX con celdas de texto."
 ],
 [
  "text-docx",
  "UTF-8 टेक्स्ट से DOCX बनाएँ।",
  "Crea un DOCX a partir de texto UTF-8."
 ],
 [
  "docx-content-pdf",
  "केवल प्रिंट योग्य ASCII टेक्स्ट निकालें, मूल लेआउट नहीं।",
  "Extrae texto ASCII imprimible, sin conservar el diseño."
 ],
 [
  "xlsx-content-pdf",
  "कैश किए हुए प्रिंट योग्य ASCII सेल मान निर्यात करें, लेआउट नहीं।",
  "Exporta valores de celda ASCII imprimibles almacenados, sin conservar el diseño."
 ],
 [
  "sha256",
  "फ़ाइल की अखंडता का हैश निकालें।",
  "Calcula el hash de integridad del archivo."
 ],
 [
  "zip",
  "एक फ़ाइल को ZIP में संपीड़ित करें।",
  "Comprime un archivo en ZIP."
 ],
 [
  "zip-inspect",
  "बिना निकाले फ़ाइलों के नाम और आकार देखें।",
  "Enumera nombres y tamaños sin extraer archivos."
 ],
 [
  "still-video",
  "संगत ब्राउज़र में छोटा IVF वीडियो बनाएँ।",
  "Crea un vídeo IVF corto en un navegador compatible."
 ],
 [
  "json-csv",
  "नेस्टेड JSON को समतल करें और स्प्रेडशीट फ़ॉर्मूले निष्क्रिय करें।",
  "Aplana JSON anidado y neutraliza fórmulas de hojas de cálculo."
 ],
 [
  "json-format",
  "JSON की जाँच करें और कुंजियों को क्रम में फ़ॉर्मैट करें।",
  "Valida y formatea JSON con claves ordenadas."
 ],
 [
  "url-decode",
  "प्रतिशत-एन्कोडेड UTF-8 को सख्ती से डिकोड करें।",
  "Decodifica UTF-8 codificado con porcentajes de forma estricta."
 ],
 [
  "image-smart",
  "मापी गई गुणवत्ता सीमा पूरी करने वाला सबसे छोटा मूल एन्कोडिंग चुनें।",
  "Selecciona la codificación nativa más pequeña que cumpla los umbrales de calidad medidos."
 ],
 [
  "pdf-remove-pages",
  "बाकी पृष्ठों का क्रम बनाए रखते हुए चुने हुए पृष्ठ हटाएँ।",
  "Elimina páginas seleccionadas conservando el orden de las restantes."
 ],
 [
  "pdf-page-counter",
  "बिना एन्क्रिप्शन वाले PDF के पृष्ठ गिनें।",
  "Cuenta las páginas de un PDF sin cifrar."
 ],
 [
  "pdf-flatten",
  "समर्थित इंटरैक्टिव फ़ॉर्म फ़ील्ड स्थिर करें।",
  "Aplana los campos interactivos compatibles."
 ],
 [
  "images-to-pdf",
  "JPEG, PNG और WebP छवियों को PDF में जोड़ें।",
  "Combina imágenes JPEG, PNG y WebP en un PDF."
 ],
 [
  "batch-image-converter",
  "कई छवियाँ बदलें और ZIP डाउनलोड करें।",
  "Convierte varias imágenes y descarga un ZIP."
 ],
 [
  "file-format-inspector",
  "समर्थित फ़ाइल सिग्नेचर पहचानें; मैलवेयर स्कैन नहीं।",
  "Identifica firmas de archivo compatibles; no analiza malware."
 ],
 [
  "batch-file-renamer",
  "क्रमिक नाम वाली प्रतियाँ ZIP में बनाएँ।",
  "Crea copias con nombres secuenciales en un ZIP."
 ],
 [
  "duplicate-file-finder",
  "SHA-256 मिलाएँ और समान बाइट की पुष्टि करें।",
  "Compara SHA-256 y verifica que los bytes sean idénticos."
 ],
 [
  "batch-find-replace",
  "चुनी हुई UTF-8 फ़ाइलों में सटीक टेक्स्ट बदलें।",
  "Reemplaza texto literal en los archivos UTF-8 seleccionados."
 ],
 [
  "csv-cleaner",
  "मानों की अतिरिक्त जगह, खाली और दोहराई गई पंक्तियाँ हटाएँ; फ़ॉर्मूला उपसर्ग निष्क्रिय करें।",
  "Recorta espacios, elimina filas vacías o duplicadas y neutraliza prefijos de fórmulas."
 ],
 [
  "csv-column-extractor",
  "कॉलम संख्या और क्रम के अनुसार चुनें।",
  "Selecciona columnas por número y orden."
 ],
 [
  "word-counter",
  "रिक्त स्थान से अलग शब्द, यूनिकोड कोड पॉइंट और पंक्तियाँ गिनें।",
  "Cuenta palabras separadas por espacios, puntos de código Unicode y líneas."
 ],
 [
  "case-converter",
  "UTF-8 टेक्स्ट को बड़े या छोटे अक्षरों में बदलें।",
  "Convierte texto UTF-8 a mayúsculas o minúsculas."
 ],
 [
  "text-find-replace",
  "UTF-8 टेक्स्ट में अक्षर-केस संवेदनशील सटीक बदलाव करें।",
  "Reemplaza texto literal en UTF-8 respetando mayúsculas y minúsculas."
 ],
 [
  "pdf-visual-signature",
  "टाइप किया हुआ दृश्य हस्ताक्षर जोड़ें; क्रिप्टोग्राफ़िक हस्ताक्षर नहीं।",
  "Añade una firma visual escrita; no es una firma criptográfica."
 ],
 [
  "pdf-form-filler",
  "फ़ील्ड नामों की मैपिंग से समर्थित फ़ॉर्म भरें।",
  "Rellena campos interactivos compatibles mediante un mapa de nombres."
 ],
 [
  "image-cropper",
  "प्रतिशत निर्देशांकों से छवि काटें।",
  "Recorta una imagen mediante coordenadas porcentuales."
 ],
 [
  "image-rotate-flip",
  "घुमाव और प्रतिबिंब लागू करें।",
  "Aplica rotación y reflejo."
 ],
 [
  "image-watermark",
  "दिखाई देने वाला टेक्स्ट वॉटरमार्क जोड़ें।",
  "Añade una marca de agua de texto visible."
 ],
 [
  "image-metadata-cleaner",
  "मूल मेटाडेटा कॉपी किए बिना पिक्सेल को PNG में फिर से एन्कोड करें।",
  "Recodifica los píxeles como PNG sin copiar los metadatos originales."
 ],
 [
  "image-privacy-redactor",
  "चुने हुए पिक्सेल को ठोस काले रंग से बदलें।",
  "Sustituye los píxeles seleccionados por negro sólido."
 ],
 [
  "passport-photo-maker",
  "चुने हुए पिक्सेल आकार में छवि फ़िट करें; आधिकारिक मानक की पुष्टि नहीं।",
  "Ajusta la imagen a dimensiones elegidas; no verifica requisitos oficiales."
 ],
 [
  "image-publishing-pack",
  "PNG के कई संस्करण ZIP में बनाएँ।",
  "Genera variantes PNG en un ZIP."
 ],
 [
  "xlsx-file-to-csv",
  "वर्कशीट के कैश किए गए सेल मान निर्यात करें।",
  "Exporta valores de celda almacenados de una hoja."
 ],
 [
  "xlsx-file-to-json",
  "पहली पंक्ति को JSON फ़ील्ड नामों की तरह उपयोग करें।",
  "Usa la primera fila como nombres de campos JSON."
 ],
 [
  "spreadsheet-merger",
  "समान हेडर वाली वर्कशीट टेक्स्ट सेल के रूप में जोड़ें।",
  "Combina hojas con encabezados coincidentes como celdas de texto."
 ],
 [
  "zip-extractor",
  "CRC और आकार की जाँच के साथ एक नामित एंट्री निकालें।",
  "Extrae una entrada por nombre verificando CRC y tamaño."
 ],
 [
  "invoice-generator",
  "सटीक दशमलव कुल वाली मदवार PDF चालान बनाएँ।",
  "Crea una factura PDF detallada con totales decimales exactos."
 ],
 [
  "quotation-generator",
  "सटीक दशमलव कुल वाला मदवार PDF मूल्य प्रस्ताव बनाएँ।",
  "Crea un presupuesto PDF detallado con totales decimales exactos."
 ],
 [
  "certificate-generator",
  "प्रिंट करने योग्य उपलब्धि प्रमाणपत्र बनाएँ।",
  "Crea un certificado de logro imprimible."
 ],
 [
  "business-proposal-generator",
  "कई पृष्ठों वाला PDF व्यावसायिक प्रस्ताव बनाएँ।",
  "Crea una propuesta comercial PDF de varias páginas."
 ],
 [
  "text-diff",
  "सीमित पंक्ति-दर-पंक्ति तुलना करें।",
  "Compara línea por línea con límites de procesamiento."
 ],
 [
  "regex-tester",
  "समय सीमा वाले वर्कर में रेगुलर एक्सप्रेशन चलाएँ।",
  "Ejecuta expresiones regulares en un worker con límite de tiempo."
 ],
 [
  "qr-code-generator",
  "खाली सीमा सहित UTF-8 QR PNG बनाएँ।",
  "Crea un QR PNG UTF-8 con zona silenciosa."
 ],
 [
  "svg-to-png",
  "सुरक्षित सीमित SVG प्रारूप को रास्टर छवि बनाएँ।",
  "Rasteriza un subconjunto seguro y restringido de SVG."
 ],
 [
  "qr-code-scanner",
  "लिंक खोले बिना QR छवियाँ स्थानीय रूप से डिकोड करें।",
  "Decodifica imágenes QR localmente sin abrir enlaces."
 ],
 [
  "barcode-generator",
  "CODE128, CODE39 या EAN-13 PNG बनाएँ।",
  "Genera PNG CODE128, CODE39 o EAN-13."
 ],
 [
  "converter",
  "समर्थित फ़ाइलों का एक साथ रूपांतरण करें।",
  "Convierte archivos compatibles por lotes."
 ],
 [
  "file-workflows",
  "आर्काइव और चेकसम उपयोगिताएँ।",
  "Utilidades de archivos comprimidos y sumas de verificación."
 ],
 [
  "pdf-workspace",
  "PDF पृष्ठ व्यवस्थित, घुमाएँ, दोहराएँ और वॉटरमार्क जोड़ें।",
  "Organiza, gira, duplica páginas y añade marcas de agua."
 ],
 [
  "photo-workspace",
  "छवि काटें, घुमाएँ, पलटें, आकार और प्रारूप बदलें।",
  "Recorta, gira, voltea, redimensiona y convierte imágenes."
 ]
];
export const localizedDescriptions=Object.freeze(Object.fromEntries(descriptions.map(([id,hi,es])=>[id,Object.freeze({hi,es})])));
