// Restricted SVG rasterization; reject active content, resource references and XML entities.
export async function rasterSvg(file,o){
 if(!(file instanceof Blob)||!file.size||file.size>2*1048576)throw Error('Choose SVG up to 2 MB.');
 const source=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
 if(/<!DOCTYPE|<!ENTITY|<\?/i.test(source.replace(/^\s*<\?xml\s+[^?]*\?>/i,'')))throw Error('External declarations are not allowed.');
 const doc=new DOMParser().parseFromString(source,'image/svg+xml'),root=doc.documentElement;
 if(doc.querySelector('parsererror')||root.localName!=='svg'||root.namespaceURI!=='http://www.w3.org/2000/svg')throw Error('Invalid SVG.');
 const allow=new Set(['svg','g','path','rect','circle','ellipse','line','polyline','polygon','text','tspan','title','desc']);
 const nodes=[root,...root.querySelectorAll('*')];if(nodes.length>5000)throw Error('Too many elements.');
 for(const node of nodes){if(node.namespaceURI!=='http://www.w3.org/2000/svg'||!allow.has(node.localName))throw Error('Unsupported SVG element: '+node.localName);for(const a of [...node.attributes]){if(/^on/i.test(a.localName)||/href|src|style/i.test(a.localName)||/url\s*\(|@import|expression\s*\(|javascript:|data:/i.test(a.value))throw Error('Resource references and active styles are not allowed.');}}
 const width=Number(o.width),height=Number(o.height);if(![width,height].every(n=>Number.isInteger(n)&&n>=32&&n<=2048))throw Error('Dimensions must be 32–2048 pixels.');
 root.setAttribute('width',width);root.setAttribute('height',height);const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(doc)],{type:'image/svg+xml'}));const im=new Image();let canvas;
 try{await new Promise((resolve,reject)=>{im.onload=resolve;im.onerror=()=>reject(Error('SVG cannot be rendered.'));im.src=url;});canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;canvas.getContext('2d').drawImage(im,0,0,width,height);const blob=await new Promise((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error('PNG encoding failed.')),'image/png'));return {blob,filename:'vector.png',note:'Safe SVG subset rasterized locally.'};}finally{URL.revokeObjectURL(url);if(canvas)canvas.width=canvas.height=1;}
}
export async function heicNative(file){
 if(!(file instanceof Blob)||!file.size||file.size>8*1048576)throw Error('Choose HEIC up to 8 MB.');
 const b=new Uint8Array(await file.slice(0,64).arrayBuffer()),str=(i,n)=>String.fromCharCode(...b.slice(i,i+n));
 if(str(4,4)!=='ftyp'||!['heic','heix','hevc','hevx','heim','heis'].some(x=>str(8,b.length-8).includes(x)))throw Error('Choose a HEIC/HEIF file.');
 // Do not decode untrusted HEIC without bounded dimension/item preflight. Native support alone is insufficient.
 throw Error('HEIC decoder is not qualified in this review build.');
}
