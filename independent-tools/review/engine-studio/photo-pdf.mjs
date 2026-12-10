// Original bounded PDF 1.4 writer for raster-image pages. No PDF input or font embedding.
export const paperSizes={a4:[595.28,841.89],letter:[612,792]};
const T=new TextEncoder();
const fmt=n=>(Math.round(n*1000)/1000).toString();
const MiB=1048576;

export function pageLayout(width,height,{paper='a4',orientation='auto',margin=24}={}){
 if(!Number.isSafeInteger(width)||!Number.isSafeInteger(height)||width<1||height<1||!Object.hasOwn(paperSizes,paper)||!['auto','portrait','landscape'].includes(orientation)||!Number.isInteger(margin)||margin<0||margin>96)throw Error('Invalid page size, orientation or margin.');
 const sheet=paperSizes[paper];
 const landscape=orientation==='landscape'||(orientation==='auto'&&width>height);
 const [w,h]=landscape?[sheet[1],sheet[0]]:sheet;
 const s=Math.min((w-2*margin)/width,(h-2*margin)/height),drawWidth=width*s,drawHeight=height*s;
 return {w,h,drawWidth,drawHeight,left:(w-drawWidth)/2,bottom:(h-drawHeight)/2};
}
export function jpegFrame(bytes){
 if(!(bytes instanceof Uint8Array)||bytes.length<12||bytes.length>8*MiB||bytes[0]!==255||bytes[1]!==216||bytes.at(-2)!==255||bytes.at(-1)!==217)throw Error('Invalid JPEG image stream.');
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 for(let i=2;i+4<bytes.length;){
  if(bytes[i++]!==255)break;
  while(bytes[i]===255)i++;
  const type=bytes[i++];if(type===0xda||type===0xd9)break;
  if(i+2>bytes.length)break;
  const length=view.getUint16(i);
  if(length<2||i+length>bytes.length)break;
  if(type===0xc0||type===0xc2){
   if(length<11||bytes[i+2]!==8)break;
   const height=view.getUint16(i+3),width=view.getUint16(i+5),components=bytes[i+7];
   if(width>0&&height>0&&width*height<=4000000&&[1,3].includes(components)&&length===8+3*components)return{width,height,components};
   break;
  }
  i+=length;
 }
 throw Error('Unsupported JPEG frame.');
}

export function photoPdf(images,settings,{orientations}={}){
 if(!Array.isArray(images)||images.length<1||images.length>20)throw Error('Create a PDF with 1–20 images.');
 if(orientations!==undefined&&(!Array.isArray(orientations)||orientations.length!==images.length||Array.from(orientations).some(value=>!['portrait','landscape'].includes(value))))throw Error('Invalid original photo orientations.');
 const offsets=[0],parts=[];
 let length=0;
 function add(value){
  const bytes=typeof value==='string'?T.encode(value):value;
  length+=bytes.byteLength;if(length>36*MiB)throw Error('PDF exceeds 36 MB. Try the smaller output setting.');
  parts.push(bytes);
 }
 function object(id,...chunks){
  if(id!==offsets.length)throw Error('Internal PDF object ordering error.');
  offsets.push(length);add(id+' 0 obj\n');for(const chunk of chunks)add(chunk);add('\nendobj\n');
 }
 const count=images.length;
 add('%PDF-1.4\n');add(Uint8Array.of(37,226,227,207,211,10));
 object(1,'<< /Type /Catalog /Pages 2 0 R >>');
 object(2,'<< /Type /Pages /Count '+count+' /Kids ['+images.map((_,i)=>(3+i*3)+' 0 R').join(' ')+'] >>');
 for(const [i,bytes] of images.entries()){
  const frame=jpegFrame(bytes),id=3+i*3;
  // A nearly square photo can become square when its encoded pixels are rounded.
  // Keep the original orientation while fitting the actual encoded image.
  const pageSettings=orientations&&(!settings?.orientation||settings.orientation==='auto')?{...settings,orientation:orientations[i]}:settings;
  const page=pageLayout(frame.width,frame.height,pageSettings);
  const plane='q\n'+[page.drawWidth,0,0,page.drawHeight,page.left,page.bottom].map(fmt).join(' ')+' cm\n/Photo Do\nQ\n';
  object(id,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+fmt(page.w)+' '+fmt(page.h)+'] /Resources << /XObject << /Photo '+(id+2)+' 0 R >> >> /Contents '+(id+1)+' 0 R >>');
  object(id+1,'<< /Length '+T.encode(plane).byteLength+' >>\nstream\n',plane,'endstream');
  object(id+2,'<< /Type /XObject /Subtype /Image /Width '+frame.width+' /Height '+frame.height+' /ColorSpace /'+(frame.components===1?'DeviceGray':'DeviceRGB')+' /BitsPerComponent 8 /Filter /DCTDecode /Length '+bytes.length+' >>\nstream\n',bytes,'\nendstream');
 }
 const xref=length;
 add('xref\n0 '+offsets.length+'\n0000000000 65535 f \n');
 for(const loc of offsets.slice(1))add(String(loc).padStart(10,'0')+' 00000 n \n');
 add('trailer\n<< /Size '+offsets.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n');
 return new Blob(parts,{type:'application/pdf'});
}
