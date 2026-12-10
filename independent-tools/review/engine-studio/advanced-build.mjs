const imageAccept='image/jpeg,image/png,image/webp';
const csvAccept='.csv,.tsv,.txt,text/csv,text/tab-separated-values';
const wavAccept='.wav,audio/wav,audio/x-wav,audio/wave';
const upload=(id,title,desc,accept,multiple=false)=>'<label class="es-drop aw-drop" data-drop="'+id+'"><strong>'+title+'</strong><span>'+desc+'</span><input id="'+id+'" type="file" aria-label="'+title+'" accept="'+accept+'"'+(multiple?' multiple':'')+'></label>';
const fmt=[['auto','Detect automatically'],[',','Comma'],[';','Semicolon'],['tab','Tab'],['|','Pipe']];
const select=(id,label,options)=>'<label for="'+id+'">'+label+'</label><select id="'+id+'" name="'+id+'">'+options.map(([v,t])=>'<option value="'+v+'">'+t+'</option>').join('')+'</select>';
const number=(id,label,min,max,value,step='1',required=true)=>'<label for="'+id+'">'+label+'</label><input type="number" id="'+id+'" name="'+id+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+value+'"'+(required?' required':'')+'>';
const toggle=(id,label,checked=false)=>'<label class="es-check"><input type="checkbox" name="'+id+'"'+(checked?' checked':'')+'> '+label+'</label>';
const text={
 'pdf-compress':{
  pick:upload('files','Add a PDF','Drop a PDF here, or choose one from your device.','.pdf,application/pdf'),
  limits:'One unsigned, unencrypted PDF · 24 MiB maximum',
  title:'Add your document',sequence:'Compress PDF',
  settings:select('mode','Compression mode',[['balanced','Balanced · reduce photo size'],['lossless','Lossless · compress unchanged page data'],['smaller','Smaller file · stronger photo compression']])+select('edge','Maximum embedded photo edge',[['0','Use the mode default'],['1000','1,000 pixels'],['1400','1,400 pixels'],['1800','1,800 pixels'],['2400','2,400 pixels'],['3000','3,000 pixels']])+
   '<p class="es-muted">Balanced and Smaller file shrink supported RGB JPEG images. Text and vectors stay as they are. Already-optimized files may not get smaller. Signed, encrypted, incrementally saved and some complex PDFs are not changed.</p>'
 },
 'batch-image-fit':{
  pick:upload('files','Add images','Drop JPG, PNG, or WebP here, or choose files.',imageAccept,true),
  limits:'Up to 12 static images · 12 MB each · 48 MB combined',
  title:'Add your images',sequence:'Fit each image',
  settings:number('target','Maximum size per image (KiB)',1,5120,100)+select('format','Output format',[['image/webp','WebP'],['image/jpeg','JPEG · white background'],['image/png','PNG · lossless output']])+number('maxEdge','Maximum edge (pixels)',64,4096,2000)+toggle('allowResize','Resize when necessary',true)+toggle('includeOver','Include over-limit images in a separate folder')+
   '<p class="es-muted">Results are checked against their actual saved size. A report is included in every ZIP, even if no image fits.</p>'
 },
 'csv-reconcile':{
  pick:upload('earlier','Earlier CSV','The original or previous export.',csvAccept)+upload('later','Later CSV','The updated export to compare.',csvAccept),
  limits:'UTF-8 CSV or TSV · 2 MB per file · header row required',
  title:'Choose the two exports',sequence:'Compare records',
  settings:select('beforeDelimiter','Earlier separator',fmt)+select('afterDelimiter','Later separator',fmt)+select('key','Match rows by',[['','Add both files to see shared columns']])+toggle('trim','Ignore spaces around IDs',true)+
   '<p class="es-muted">IDs are case-sensitive and leading zeroes are preserved. Duplicate or empty IDs go into a conflict report. Cell changes are compared in columns the two files share.</p>'
 },
 'wav-audio':{
  pick:upload('files','Add WAV clips','Drop WAV files here, or choose files.',wavAccept,true),
  limits:'Up to 8 PCM16 WAV files · 24 MB combined · all mono or all stereo',
  title:'Arrange the clips',sequence:'Render audio',
  settings:select('rate','Output sample rate',[['0','Keep original (clips must match)'],['22050','22,050 Hz'],['44100','44,100 Hz'],['48000','48,000 Hz'],['96000','96,000 Hz']])+number('crossfade','Crossfade between clips (seconds)',0,2,'0.00','0.01')+
   '<div class="aw-pair"><div>'+number('start','Trim start (seconds)',0,5000,'0.00','0.01')+'</div><div>'+number('end','Trim end (optional)',0,5000,'','0.01',false)+'</div></div>'+number('fade','Fade at each end (seconds)',0,3,'0.00','0.01')+toggle('normalize','Set the loudest peak to −1 dBFS')+number('noiseProfile','Noise-only start of the trimmed audio (seconds, 0 = off)',0,2,'0.00','0.01')+
   '<p class="es-muted">Trim is measured after joining. Noise reduction needs 0.15–2 seconds containing noise only and supports up to 2 million output samples. WAV only; no MP3 or video input.</p>'
 }
};
export function advancedPage(s){
 const p=text[s.id];
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta name="theme-color" content="#163b2c"><title>'+s.title+' | YorpHives Free Tools</title><link rel="icon" href="/tools/brand-icon.webp" type="image/webp"><link rel="stylesheet" href="/engine-studio/studio.css"><link rel="stylesheet" href="/engine-studio/workbench-tools.css"><script type="module" src="/engine-studio/workbench-tools.mjs"></script></head><body data-advanced="'+s.id+'"><header class="es-header"><div class="es-wrap es-header-inner"><a href="/tools/" class="es-brand"><img src="/tools/brand-icon.webp" width="36" height="36" alt="">Free Tools</a><a href="/tools/">Browse tools</a><span>Private preview</span></div></header><main class="es-wrap aw-main"><section class="es-top aw-title"><span class="es-kicker">'+(s.id==='pdf-compress'?'PDF Studio':s.category+' workshop')+'</span><h1>'+s.title+'</h1><p>'+s.description+'</p><span class="es-private">Runs in your browser · No uploads</span></section><div class="es-grid aw-grid"><section class="es-panel" aria-labelledby="input-title"><p class="es-kicker">Step 1</p><h2 id="input-title">'+p.title+'</h2><div class="aw-slots">'+p.pick+'</div><p class="es-muted">'+p.limits+'</p><p id="files-status" role="status" hidden></p><ol id="queue" class="es-queue"></ol><section id="input-wave" hidden><h3>Waveform of the first clip</h3><canvas id="source-canvas" width="730" height="128" role="img" aria-label="Audio waveform of the first clip"></canvas><p id="source-info" class="es-muted"></p></section></section><form id="options" class="es-panel es-form"><p class="es-kicker">Step 2</p><h2>Choose options</h2>'+p.settings+'<div class="es-actions"><button class="es-primary" type="submit" id="run" disabled>'+p.sequence+'</button><button type="button" id="cancel" hidden>Cancel</button></div><p id="progress" class="es-muted" role="status" aria-live="polite">Add files to get started.</p></form></div><section id="result" class="es-panel es-result" aria-labelledby="result-title" hidden><div class="es-result-head"><div><p class="es-kicker">Step 3</p><h2 id="result-title">Review your result</h2></div><div class="es-actions"><a class="es-primary" id="download" download>Download</a><a id="report" download hidden>Save report</a></div></div><div id="overview" class="aw-metrics"></div><p id="summary" role="status"></p><div id="details"></div><section id="output-wave" hidden><h3>Rendered audio</h3><canvas id="output-canvas" width="730" height="128" role="img" aria-label="Waveform of the rendered audio"></canvas><audio id="listen" controls preload="metadata"></audio></section></section><footer><span>YorpHives · Free Tools</span><a href="/engine-sources/">Engine sources</a><a href="/tools/">Back to directory</a></footer></main></body></html>';
}
