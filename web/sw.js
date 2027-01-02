// Keeps the web app itself, and nothing else: no contact, no password and no answer of a server ever goes in here.
// The build fills in the version and the files.
const VERSION="__VERSION__",FILES=__FILES__,NAME="contacts-app-"+VERSION;
self.addEventListener("install",e=>e.waitUntil(caches.open(NAME).then(c=>c.addAll(FILES.map(f=>new Request(f,{cache:"reload",credentials:"omit"}))))));
self.addEventListener("activate",e=>e.waitUntil(caches.keys().then(all=>Promise.all(all.filter(n=>n.startsWith("contacts-app-")&&n!==NAME).map(n=>caches.delete(n)))).then(()=>self.clients.claim())));
self.addEventListener("message",e=>{if(e.data==="start")self.skipWaiting();});
self.addEventListener("fetch",e=>{
 const url=new URL(e.request.url);
 if(e.request.method!=="GET"||url.origin!==self.location.origin)return;
 const path=url.pathname==="/index.html"?"/":url.pathname;
 if(!FILES.includes(path))return;
 e.respondWith(caches.open(NAME).then(c=>c.match(path)).then(kept=>kept||fetch(e.request)));
});
