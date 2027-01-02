// The web app itself is kept in the browser, so it opens without a connection. A new version is taken whole or not at all.
// It takes over when Contacts is opened the next time. While Contacts is open, it is only offered.
let tell=null,ready=null,free=()=>true;
export function onNewVersion(f,isFree){tell=f;free=isFree;f(!!ready);return()=>{tell=null;};}
export function startNewVersion(){if(ready)swap(ready,()=>true);}
// The old version has to come to rest before the new one may start. That can take half a minute, and by then somebody may be
// reading. So the page is only loaded again right at the start or while nobody looks; otherwise the next opening has the new version.
function swap(worker,may){navigator.serviceWorker.addEventListener("controllerchange",()=>{ready=null;tell?.(false);if(may())location.reload();},{once:true});worker.postMessage("start");}
export function keepUpToDate(){
 const box=navigator.serviceWorker;if(!box)return;
 const begin=()=>box.getRegistration().then(was=>{if(was?.waiting&&box.controller)swap(was.waiting,()=>free()&&(performance.now()<4000||document.hidden));return box.register("/sw.js",{updateViaCache:"none"});}).then(reg=>{
  const found=()=>{const next=reg.installing;next?.addEventListener("statechange",()=>{if(next.state==="installed"&&box.controller){ready=next;tell?.(true);}});};
  reg.addEventListener("updatefound",found);found();
  // An app on the home screen may stay open for days.
  setInterval(()=>{if(navigator.onLine)reg.update().catch(()=>{});},6*3600e3);
 }).catch(()=>{});
 if(document.readyState==="complete")begin();else addEventListener("load",begin,{once:true});
}
