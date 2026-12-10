export const studios=[
 {id:'image-fit',title:'Image Fit',category:'Image',icon:'IMG',label:'01 / Image',description:'Reach a file-size target without guessing at the quality slider.',keywords:'reduce photos image compress target kb png jpg jpeg webp resize',workspace:'Pick an image',note:'JPG, PNG or WebP · 12 MB · animation is not supported.'},
 {id:'photo-pdf',title:'Photo to PDF',category:'PDF',icon:'PDF',label:'02 / Document',description:'Arrange photos into a clean, print-ready PDF in the order you choose.',keywords:'image pictures jpeg png pdf combine scanned files compose print a4 letter',workspace:'Add your pages',note:'Up to 20 JPG, PNG or WebP images · 12 MB each · 60 MB total.'},
 {id:'data-clean',title:'CSV Cleanroom',category:'Data',icon:'CSV',label:'03 / Data',description:'Clean a CSV, inspect its columns and export a safer copy.',keywords:'clean csv spreadsheet trim deduplicate profile data tsv delimiter duplicates rows table',workspace:'Open a data file',note:'UTF-8 CSV or TSV · 2 MB · header row required.'},
 {id:'document-scan',title:'Document Scanner',category:'PDF',icon:'SCAN',label:'04 / Scan',description:'Straighten a photographed page and clean up its contrast with adjustable corners.',keywords:'scan scanner document photo perspective crop paper image straighten',workspace:'Add a document photo',note:'One JPG, PNG or WebP · 12 MB · use a contrasting background for the outline guess.'}
].map(x=>Object.freeze({...x,path:'/engine-studio/'+x.id+'/'}));

// Independently implemented upgrades, with a shared inspect/preview/export workspace.
studios.unshift(...[
 {id:'batch-image-fit',title:'Batch Image Fit',category:'Image',icon:'IMG',label:'01 / Image',description:'Compress a batch to a real file-size limit. Keep the best fit, flag over-limit files, and download one ZIP.',keywords:'batch compress jpeg png webp image optimize resize zip target kb',advanced:true},
 {id:'csv-reconcile',title:'CSV Reconcile',category:'Data',icon:'CSV',label:'02 / Data',description:'Compare two exports by ID. See added, removed and changed records, with duplicate IDs flagged.',keywords:'csv compare reconcile spreadsheets differences merge match rows keyed order id data',advanced:true},
 {id:'wav-audio',title:'WAV Audio Studio',category:'Media',icon:'WAV',label:'03 / Audio',description:'Trim and join WAV clips, smooth the transitions, and preview the waveform before downloading.',keywords:'wav audio join crossfade trim normalize waveform sound clip',advanced:true}
].map(s=>Object.freeze({...s,path:'/engine-studio/'+s.id+'/'})));
