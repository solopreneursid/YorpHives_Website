import {interfaceStrings} from './interface-strings.mjs';
import {catalog} from './catalog.mjs';
import {localizedTitles,localizedDescriptions} from './tool-languages.mjs';
// Navigation and common workflow controls. Untranslated engine-specific strings fall back to English.
const KEY='yh-preview-language-v1',dict={en:['All tools','Search tools · Ctrl/⌘ K','Privacy & settings','Start with your files','Quick actions','Saved tools','Recent tools'],hi:['सभी टूल','टूल खोजें · Ctrl/⌘ K','गोपनीयता और सेटिंग','अपनी फ़ाइलों से शुरू करें','त्वरित कार्य','सहेजे गए टूल','हाल के टूल'],es:['Todas las herramientas','Buscar herramientas · Ctrl/⌘ K','Privacidad y ajustes','Empieza con tus archivos','Acciones rápidas','Herramientas guardadas','Herramientas recientes']};
export function bindLanguage(bar){const select=document.createElement('select');select.setAttribute('aria-label','Interface language (some tool-specific text remains English)');for(const [id,label] of [['en','English'],['hi','हिन्दी'],['es','Español']])select.append(new Option(label,id));let lang='en';try{lang=localStorage.getItem(KEY)||'en';}catch{}if(!Object.hasOwn(dict,lang))lang='en';select.value=lang;function apply(){const d=dict[select.value];for(const [i,e] of [...bar.children].slice(0,3).entries()){e.textContent=d[i];e.lang=select.value;}const dashboard=document.getElementById('yp-dashboard');if(dashboard)for(const [i,e] of [...dashboard.querySelectorAll('h2,h3')].entries()){if(d[i+3]){e.textContent=d[i+3];e.lang=select.value;}}}select.onchange=()=>{try{localStorage.setItem(KEY,select.value);}catch{}apply();};bar.append(select);apply();bindCommon(select);}

const common=[
 ['Choose files','फ़ाइलें चुनें','Elegir archivos'],['Drop files or choose from your device','फ़ाइलें यहाँ छोड़ें या डिवाइस से चुनें','Arrastra archivos o elige desde tu dispositivo'],
 ['Choose files first. See compatible tasks based on their detected formats.','पहले फ़ाइलें चुनें। उनके प्रारूप के आधार पर उपलब्ध कार्य देखें।','Elige archivos primero. Consulta las tareas compatibles con su formato.'],
 ['Clear selection','चयन साफ़ करें','Borrar selección'],['Manage local preferences','स्थानीय प्राथमिकताएँ प्रबंधित करें','Gestionar preferencias locales'],
 ['Drop files here or browse','फ़ाइलें यहाँ छोड़ें या ब्राउज़ करें','Arrastra archivos aquí o explora'],['Clear all','सभी साफ़ करें','Borrar todo'],['Convert files','फ़ाइलें बदलें','Convertir archivos'],
 ['Cancel','रद्द करें','Cancelar'],['Prepare ZIP','ZIP तैयार करें','Preparar ZIP'],['Download ZIP','ZIP डाउनलोड करें','Descargar ZIP'],
 ['Conversion presets','रूपांतरण प्रीसेट','Ajustes predefinidos'],['Apply preset','प्रीसेट लागू करें','Aplicar ajuste'],['Export image settings','छवि सेटिंग निर्यात करें','Exportar ajustes de imagen'],
 ['Image settings','छवि सेटिंग','Ajustes de imagen'],['Quality (%)','गुणवत्ता (%)','Calidad (%)'],['Maximum edge (px)','अधिकतम किनारा (px)','Lado máximo (px)'],
 ['Process','प्रक्रिया शुरू करें','Procesar'],['Generate output','आउटपुट बनाएँ','Generar resultado'],['Download result','परिणाम डाउनलोड करें','Descargar resultado'],
 ['Reset','रीसेट करें','Restablecer'],['Local project','स्थानीय प्रोजेक्ट','Proyecto local'],['Save on this device','इस डिवाइस पर सहेजें','Guardar en este dispositivo'],['Resume saved project','सहेजा प्रोजेक्ट खोलें','Reanudar proyecto'],['Delete saved project','सहेजा प्रोजेक्ट हटाएँ','Eliminar proyecto guardado'],
 ['Crop left %','बाएँ से काटें %','Recorte izquierdo %'],['Crop top %','ऊपर से काटें %','Recorte superior %'],['Crop width %','कटाई की चौड़ाई %','Ancho del recorte %'],['Crop height %','कटाई की ऊँचाई %','Alto del recorte %'],
 ['Rotation','घुमाव','Rotación'],['Flip','पलटें','Voltear'],['Output','आउटपुट','Salida'],['Maximum edge','अधिकतम किनारा','Lado máximo'],['Quality %','गुणवत्ता %','Calidad %'],
 ['Rotate','घुमाएँ','Girar'],['Duplicate','प्रतिलिपि बनाएँ','Duplicar'],['Remove','हटाएँ','Eliminar'],
 ['Privacy and preferences','गोपनीयता और प्राथमिकताएँ','Privacidad y preferencias'],['Local activity','स्थानीय गतिविधि','Actividad local'],['Browser capabilities','ब्राउज़र क्षमताएँ','Funciones del navegador'],
 ['Offline and saved projects','ऑफ़लाइन और सहेजे प्रोजेक्ट','Sin conexión y proyectos guardados'],['Enable offline app','ऑफ़लाइन ऐप सक्षम करें','Activar aplicación sin conexión'],['Remove offline cache','ऑफ़लाइन कैश हटाएँ','Eliminar caché sin conexión'],
 ['Delete all saved projects','सभी सहेजे प्रोजेक्ट हटाएँ','Eliminar todos los proyectos guardados'],['Commercial policy','व्यावसायिक नीति','Política comercial'],['Install app','ऐप इंस्टॉल करें','Instalar aplicación']
];
const allTitles=[...catalog.map(([id,title])=>[id,title]),['converter','File converter'],['file-workflows','File workflows'],['pdf-workspace','PDF workspace'],['photo-workspace','Photo workspace']];
for(const [id,title] of allTitles){const t=localizedTitles[id];if(t)common.push([title,t.hi,t.es]);}
const descriptions=[...catalog.map(([id,,,,,description])=>[id,description]),['converter','Convert supported files in batches.'],['file-workflows','Archives and checksums.'],['pdf-workspace','Organize, rotate, duplicate and watermark pages.'],['photo-workspace','Crop, rotate, flip, resize and convert images.']];
for(const [id,description] of descriptions){const d=localizedDescriptions[id];if(d)common.push([description,d.hi,d.es]);}
const table=new Map([...common,...interfaceStrings].map(r=>[r[0],r]));const original=new WeakMap();
function bindCommon(select){
 const targets='#tool-title,#tool-description,#workspace h1,#workspace p,#catalog .card span,#st-editor h2,#studio h1,.yp-link,#yp-actions button,.ys-card [data-engine],#catalog .card strong,#yp-drop strong,#yp-dashboard > p,#yp-dashboard > button,#yp-dashboard > p a,#uc-drop strong,#uc-form button,#uc-form h2,#uc-form label,#uc-zip-link,#tool-form > button,#st-editor label,#st-editor button,.st-actions button,.st-actions a,.st-project h2,.st-project button,#yp-settings h1,#yp-settings h2,#yp-settings button,#tool-form label,#tool-form option,#limits,#status,#download,#back,#save-current,label.search,#pending h2,#uc-form option,main .uc-panel h2,main .uc-panel label,main .uc-panel button';
 function translate(){const col={en:0,hi:1,es:2}[select.value]||0;for(const e of document.querySelectorAll(targets)){for(const n of e.childNodes){if(n.nodeType!==Node.TEXT_NODE)continue;const current=n.nodeValue.trim();let row=table.get(current)||original.get(n);if(!row)continue;if(!row.includes(current))continue;original.set(n,row);const next=n.nodeValue.replace(current,row[col]);if(n.nodeValue!==next)n.nodeValue=next;e.lang=select.value;}}}
 select.addEventListener('change',translate);const observer=new MutationObserver(translate);const root=document.body;if(root)observer.observe(root,{childList:true,subtree:true});translate();
}
