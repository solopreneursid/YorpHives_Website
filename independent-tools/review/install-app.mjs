// Install only via the browser's user-initiated native prompt. No simulated installation.
let promptEvent=null;const button=document.getElementById('yp-install'),status=document.getElementById('yp-install-status');
if(button&&status){
 const sync=()=>{button.disabled=!promptEvent;};
 window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();promptEvent=e;sync();status.textContent='Your browser offers application installation.';});
 window.addEventListener('appinstalled',()=>{promptEvent=null;sync();status.textContent='Application installation reported by your browser.';});
 button.onclick=async()=>{if(!promptEvent)return;const p=promptEvent;promptEvent=null;sync();try{await p.prompt();const choice=await p.userChoice;status.textContent=choice.outcome==='accepted'?'Installation accepted by your browser.':'Installation declined.';}catch(e){status.textContent='Use your browser’s Install app or Add to Home Screen menu.';}};
 if(matchMedia('(display-mode: standalone)').matches||navigator.standalone===true)status.textContent='Running in standalone application mode.';sync();
}
