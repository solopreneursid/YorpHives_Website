// Task-specific entry points: shared converter, not additional engines or directory cards.
export const conversionPages=Object.freeze([
 {from:'jpg',to:'png',title:'JPG to PNG',detail:'Convert JPEG images to PNG. PNG uses lossless encoding, but cannot restore detail lost in the original JPEG. Output files may be larger.'},
 {from:'png',to:'jpg',title:'PNG to JPG',detail:'Convert PNG images to JPEG. Transparent areas become white. Adjust quality or size for sharing and publishing.'},
 {from:'jpg',to:'webp',title:'JPG to WebP',detail:'Convert JPEG images to WebP for web publishing. Output encoding depends on browser capabilities.'},
 {from:'png',to:'webp',title:'PNG to WebP',detail:'Convert PNG images to WebP, including transparency where supported. Output encoding depends on browser capabilities.'},
 {from:'webp',to:'jpg',title:'WebP to JPG',detail:'Convert WebP images to JPEG for applications that require JPEG. Animated images are not supported.'},
 {from:'webp',to:'png',title:'WebP to PNG',detail:'Convert static WebP images to PNG. Output files may be larger; animation is not supported.'}
].map(p=>Object.freeze({...p,path:'/tools/converter/'+p.from+'-to-'+p.to+'/',indexingApproved:false})));
