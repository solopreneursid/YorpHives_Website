// YorpHives' own PDF 1.4 output writer. Creates vector/text documents; never opens input PDF.
const U=new TextEncoder(),MAX=16*1024*1024;
const coord=x=>{if(!Number.isFinite(x)||Math.abs(x)>10000)throw Error('Invalid PDF coordinate.');return String(Math.round(x*1000)/1000);};
const color=([r,g,b]=[0,0,0])=>[r,g,b].map(v=>{if(!(v>=0&&v<=1))throw Error('Invalid PDF color.');return coord(v);}).join(' ');
export const rgb=(r,g,b)=>[r,g,b];
export const fontStyles=Object.freeze({normal:0,bold:1});
const baseFonts=[{id:'F1',name:'Courier'},{id:'F2',name:'Courier-Bold'}].map(f=>Object.freeze({...f,widthOfTextAtSize(value,size){return String(value).length*size*.6;}}));
function pdfText(value){
 const s=String(value);
 if(s.length>8192||/[^\x20-\x7e\xa0-\xff]/.test(s))throw Error('This PDF template supports Western Latin characters only.');
 // WinAnsi direct bytes for printable ASCII and Latin-1 A0–FF; hex avoids literal syntax ambiguity.
 let hex='';for(let i=0;i<s.length;i++)hex+=s.charCodeAt(i).toString(16).padStart(2,'0');return '<'+hex+'>';
}
export function createPdf(){
 const pages=[];
 return {
  embedFont(style){if(style!==0&&style!==1)throw Error('Unknown PDF font style.');return baseFonts[style];},
  getPages(){return pages.slice();},
  getPageCount(){return pages.length;},
  addPage([width,height]){
   if(!(width>0&&height>0&&width<=1440&&height<=1440)||pages.length>=180)throw Error('Document layout exceeds supported size.');
   let commandBytes=0;const commands=[],append=s=>{commandBytes+=s.length;if(commandBytes>1024*1024)throw Error('Page is too complex.');commands.push(s);};
   const page={
    width,height,commands,
    drawText(text,{x=0,y=0,size=10,font=baseFonts[0],color:ink}={}){
     if(!baseFonts.includes(font)||size<=0||size>144)throw Error('Invalid PDF font or size.');
     append('BT '+color(ink)+' rg /'+font.id+' '+coord(size)+' Tf 1 0 0 1 '+coord(x)+' '+coord(y)+' Tm '+pdfText(text)+' Tj ET\n');
    },
    drawRectangle({x=0,y=0,width:w,height:h,color:fill,borderColor:stroke,borderWidth=1}){
     if(w<0||h<0||borderWidth<0||(!fill&&!stroke))throw Error('Invalid PDF rectangle.');
     append('q '+(fill?color(fill)+' rg ':'')+(stroke?color(stroke)+' RG '+coord(borderWidth)+' w ':'')+[x,y,w,h].map(coord).join(' ')+' re '+(fill?(stroke?'B':'f'):'S')+' Q\n');
    }
   };
   pages.push(page);return page;
  },
  save(){
   if(!pages.length)throw Error('Add at least one PDF page.');
   let size=0;const parts=[],offset=[0],append=value=>{
    const bytes=typeof value==='string'?U.encode(value):value;
    size+=bytes.length;if(size>MAX)throw Error('PDF exceeds the 16 MB export limit.');parts.push(bytes);
   };
   const put=(...chunks)=>{const id=offset.length;offset.push(size);append(id+' 0 obj\n');for(const c of chunks)append(c);append('\nendobj\n');};
   append('%PDF-1.4\n');append(Uint8Array.of(37,226,227,207,211,10));
   put('<< /Type /Catalog /Pages 2 0 R >>');
   put('<< /Type /Pages /Count '+pages.length+' /Kids ['+pages.map((_,i)=>(5+i*2)+' 0 R').join(' ')+'] >>');
   for(const font of baseFonts)put('<< /Type /Font /Subtype /Type1 /BaseFont /'+font.name+' /Encoding /WinAnsiEncoding >>');
   for(const [i,page] of pages.entries()){
    const {width,height,commands}=page;
    put('<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+coord(width)+' '+coord(height)+'] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents '+(6+i*2)+' 0 R >>');
    const contents=U.encode(commands.join(''));put('<< /Length '+contents.length+' >>\nstream\n',contents,'endstream');
   }
   const xref=size;append('xref\n0 '+offset.length+'\n0000000000 65535 f \n'+offset.slice(1).map(x=>String(x).padStart(10,'0')+' 00000 n \n').join(''));
   append('trailer\n<< /Size '+offset.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF\n');
   const out=new Uint8Array(size);let pos=0;for(const b of parts){out.set(b,pos);pos+=b.length;}return out;
  }
 };
}
