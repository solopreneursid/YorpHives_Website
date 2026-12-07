// Portable image conversion preset; no paths, credentials or executable options.
export function validatePreset(value){
 if(!value||typeof value!=='object'||Array.isArray(value)||value.version!==1)throw Error('Unsupported preset version.');
 const {name,to,quality,maxEdge}=value;
 if(typeof name!=='string'||!name.trim()||name.length>80||!['jpg','png','webp'].includes(to)||!Number.isInteger(quality)||quality<10||quality>100||!Number.isInteger(maxEdge)||maxEdge<64||maxEdge>6000)throw Error('Invalid image preset.');
 return Object.freeze({version:1,name:name.trim(),to,quality,maxEdge});
}
export const presets=Object.freeze([
 validatePreset({version:1,name:'Web images',to:'webp',quality:80,maxEdge:1600}),
 validatePreset({version:1,name:'Email images',to:'jpg',quality:75,maxEdge:1280}),
 validatePreset({version:1,name:'Lossless PNG',to:'png',quality:100,maxEdge:3000})
]);
