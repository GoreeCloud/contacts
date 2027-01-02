// Contacts without a connection, in a real Chromium, against a pretend DAV with invented people.
// Here the way to Contacts itself is cut, so the page has only what it kept: the app, and the contacts on this device.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {drive,pause} from './chromium.mjs';
import {start,DAV,card} from './dav-fixture.mjs';
const dir=await fs.mkdtemp(path.join(os.tmpdir(),'gc-contacts-offline-')),download=path.join(dir,'downloads');await fs.mkdir(download);
const fixture=await start(),{state}=fixture;let stop=async()=>{};
try{
 const driver=await drive(dir),{cdp,js,wait,click,input,view,edit,has,answers,tab}=driver;stop=driver.stop;
 const size=(width,height=900)=>cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false}),reload=async()=>{await js('window.before=1');await cdp('Page.reload');await wait('!window.before&&!!document.querySelector("h1,h2")');await answers(true);};
 const raw=name=>[...state.cards.values()].map(c=>c.raw.replace(/\r\n[ \t]/g,'')).filter(r=>r.includes('FN:'+name+'\r\n')),names=()=>js('[...document.querySelectorAll(".entry strong")].map(e=>e.textContent)');
 const fill=(d=driver)=>d.js('(()=>{const set=(n,v)=>{const e=document.querySelector("[name="+n+"]");if(e.readOnly)return;Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(e,v);e.dispatchEvent(new Event("input",{bubbles:true}))};set("username","owen");set("password",'+JSON.stringify(DAV.password)+');return true})()');
 const save=async()=>{await click('Save');await wait('!document.querySelector(".editor")');},page=async name=>{await click('Settings');await click(name);},inStep=()=>wait('!!document.querySelector(".strip.still")&&document.querySelector(".strip.still").textContent.includes("Everything is the same in DAV")');
 // Everything that this browser has kept, as it lies in the storage.
 const kept=()=>js('(async()=>{const db=await new Promise((ok,no)=>{const r=indexedDB.open("goreecloud-contacts");r.onsuccess=()=>ok(r.result);r.onerror=no}),all=s=>new Promise(ok=>{const r=db.transaction(s).objectStore(s).getAll();r.onsuccess=()=>ok(r.result)}),boxes=await all("cards"),keep=await all("keep");db.close();const text=b=>new TextDecoder("latin1").decode(b.data);return {cards:boxes.length,text:[...boxes,...keep.filter(k=>k.data)].map(text).join(""),readable:await crypto.subtle.exportKey("raw",keep.find(k=>k instanceof CryptoKey)).then(()=>true,()=>false),shape:[...new Set(boxes.flatMap(b=>Object.keys(b)))]}})()');
 const cached=()=>js('(async()=>{const out=[];for(const n of await caches.keys())for(const r of await (await caches.open(n)).keys())out.push(new URL(r.url).pathname);return out})()');
 await size(1280);await cdp('Page.enable');await cdp('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:download});await cdp('Page.navigate',{url:fixture.origin});await wait(has('Or start right here'));await answers(true);

 // The app is installed for later: only its own files, and everything a phone needs to put it on the home screen.
 await wait('navigator.serviceWorker.getRegistration().then(r=>!!r?.active)');const files=await cached();assert.ok(files.includes('/')&&files.some(f=>f.endsWith('.js'))&&files.every(f=>f==='/'||/^\/(assets|gc-ui)\/|^\/favicon\.ico$/.test(f)));
 assert.deepEqual(await js('fetch(document.querySelector("link[rel=manifest]").href).then(r=>r.json()).then(async m=>[m.display,m.start_url,(await Promise.all(m.icons.map(i=>createImageBitmap?fetch(i.src).then(r=>r.blob()).then(createImageBitmap).then(b=>b.width+"x"+b.height===i.sizes):0))).every(Boolean)])'),['standalone','/',true]);

 // Without an account, and from then on without anything else: the page is closed and opened while nothing answers.
 await click('Use without an account');await wait(has('Nobody is here yet.'));await click('New contact');await input('Name','Xena Without');await input('Phone numbers','3125550101');await save();
 await wait(has('Only on this device'));assert.equal(state.requests.length,0);await page('Look');await click('Everyone');
 await fixture.gone();await reload();await wait(has('Xena Without'));await view('Xena Without');await wait(has('3125550101'));await edit('Xena Without');await input('Nickname','Xen');await save();
 await click('New contact');await input('Name','Nora Field');await input('Phone numbers','(312) 555-0190');await save();await reload();await wait('document.querySelectorAll(".entry").length===2');
 let box=await kept();assert.equal(box.cards,2);assert.equal(box.readable,false);assert.deepEqual(box.shape,['iv','data']);assert.ok(!/Xena|Nora|BEGIN:VCARD|555/.test(box.text));
 // The warning is given once.
 assert.ok(await js(has('If it is lost')));await click('Understood');await wait('!('+has('If it is lost')+')');await reload();await wait(has('Xena Without'));assert.ok(!await js(has('If it is lost')));

 // Signing in later: who is here goes to DAV, and everybody from DAV comes.
 await fixture.here();await page('Sync');await wait(has('Keep them on all your devices'));await wait('!!document.querySelector("[name=username]")&&!document.querySelector("[name=server]")');await fill();await click('Sign in');await wait(has('Signed in to dav.example.com'));await click('Everyone');await inStep();
 assert.equal((await names()).length,17);assert.equal(raw('Xena Without').length,1);assert.ok(raw('Xena Without')[0].includes('NICKNAME:Xen'));assert.equal(raw('Nora Field').length,2);
 assert.ok(!(await cached()).some(f=>/dav|server/.test(f.replace('/assets/mark-dav.svg',''))));
 // Nothing but the changed contact is asked for again.
 await click('More');await click('Sync now');await pause(500);const reports=()=>state.requests.filter(([m])=>m==='REPORT').length,before=reports();await click('Sync now');await pause(500);assert.equal(reports(),before);

 // No connection at all: look up, add, change and delete. It is seen what waits, also after closing and opening.
 await cdp('Network.enable');const offline=v=>cdp('Network.emulateNetworkConditions',{offline:v,latency:0,downloadThroughput:-1,uploadThroughput:-1});
 await offline(true);await fixture.gone();await wait(has('Everything here still works.'));
 await edit('Ben Okafor');await input('Nickname','Benny');await save();await wait(has('Sent to DAV when you are back online.'));
 await click('New contact');await input('Name','Otis Offline');await save();await view('Theo Banks');await click('Move to Trash');await wait(has('3 changes will be sent later.'));assert.equal(await js('document.querySelectorAll(".waits").length'),2);
 await reload();await wait(has('3 changes wait here.'));assert.ok((await names()).includes('Otis Offline')&&!(await names()).includes('Theo Banks'));assert.equal(raw('Otis Offline').length,0);
 // Meanwhile somebody else changed the same people: one change fits, one does not.
 const put=(href,f)=>state.put(href,f(state.cards.get(href).raw));put('/owen/home/ben.vcf',r=>r.replace('END:VCARD','BDAY:1985-05-05\r\nEND:VCARD'));
 await edit('Dana Whit');await input('Job title','Coach');await save();put('/owen/home/dana.vcf',r=>r.replace('END:VCARD','TITLE:Head coach\r\nNOTE:Tuesdays\r\nEND:VCARD'));
 await offline(false);await fixture.here();await page('Sync');await wait('document.querySelector("[name=username]").value==="owen"');await fill();await click('Sign in');await click('Everyone');await wait(has('Dana Whit was changed twice'));
 const ben=raw('Ben Okafor')[0];assert.ok(ben.includes('NICKNAME:Benny')&&ben.includes('BDAY:1985-05-05'));assert.equal(raw('Otis Offline').length,1);assert.ok(raw('Theo Banks')[0].includes('X-GOREECLOUD-TRASHED:TRUE'));
 assert.ok(raw('Dana Whit')[0].includes('Head coach')&&!raw('Dana Whit')[0].includes('TITLE:Coach'));await click('Choose');await wait(has('Which one is right?'));assert.ok(await js(has('Head coach')+'&&'+has('Already put together')));
 await js('document.querySelectorAll(".which input")[0].click()');await click('Keep this');await wait('!document.querySelector(".which")');await inStep();assert.ok(raw('Dana Whit')[0].includes('TITLE:Coach')&&raw('Dana Whit')[0].includes('NOTE:Tuesdays'));

 // The same while the editor is open: the newer version arrives, and then it is asked before anything is saved.
 await edit('Hugo Lind');await input('Job title','Here');put('/owen/home/hugo.vcf',r=>r.replace('END:VCARD','TITLE:There\r\nEND:VCARD'));await js('dispatchEvent(new Event("online"))');await offline(true);await pause(200);await offline(false);await pause(900);
 await click('Save');await wait(has('Which one is right?'));await click('Keep both as two people');await wait('!document.querySelector(".which")');await inStep();assert.deepEqual(raw('Hugo Lind').map(r=>/TITLE:(\w+)/.exec(r)[1]).sort(),['Here','There']);

 // DAV breaks off in the middle. What arrived is not sent twice, and it goes on by itself.
 let cut=true;state.fail=(m,h,b)=>{if(m==='PUT'&&b.includes('FN:Mia Rowe')&&cut){cut=false;state.put(h,b);return true;}return false;};
 await edit('Mia Rowe');await input('Nickname','Mimi');await save();await wait(has("DAV isn't answering"));const puts=()=>state.requests.filter(([m])=>m==='PUT').length,sent=puts();state.fail=null;await click('Try again now');await inStep();assert.equal(puts(),sent);assert.equal(raw('Mia Rowe').length,1);
 // DAV says no to one contact. The others still go, and the person says why.
 state.says={status:413,name:'Iris Vance'};await edit('Iris Vance');await input('Nickname','Iri');await save();await wait(has('too large'));await edit('Leo Marsh');await input('Nickname','Lee');await save();await wait(has('Everything else is the same in DAV'));assert.ok(raw('Leo Marsh')[0].includes('NICKNAME:Lee')&&!raw('Iris Vance')[0].includes('NICKNAME'));
 state.says=null;await edit('Iris Vance');await input('Nickname','Iris');await save();await inStep();assert.ok(raw('Iris Vance')[0].includes('NICKNAME:Iris'));

 // Two tabs: a change in one is seen in the other, and signing out in one empties both.
 const second=await tab();await second.cdp('Page.enable');await second.cdp('Page.navigate',{url:fixture.origin});await second.wait('document.querySelectorAll(".entry").length>10');
 await second.click('New contact');await second.input('Name','Tab Two');await second.click('Save');await wait('[...document.querySelectorAll(".entry strong")].some(e=>e.textContent==="Tab Two")');for(let i=0;i<40&&!raw('Tab Two').length;i++)await pause(100);assert.equal(raw('Tab Two').length,1);

 // Every width: nothing is cut off, and everything can be hit with a finger.
 const fits=async name=>{for(const width of [320,390,719,720,900,1120,1440]){await size(width);await pause(60);assert.deepEqual(await js('[document.documentElement,...document.querySelectorAll(".list-head,.list-pane,.list-scroll,.pane,.strip,.settings-panel,.settings-nav,.book-page,.closed-words,dialog[open]")].filter(e=>e.checkVisibility()&&e.scrollWidth>e.clientWidth).map(e=>e.className||e.tagName)'),[],name+' at '+width);
  assert.deepEqual(await js('[...document.querySelectorAll("button,select,input:not([type=checkbox]):not([type=radio]):not([type=file]),label.check,.which label")].filter(e=>e.checkVisibility()).map(e=>[(e.getAttribute("aria-label")||e.textContent).slice(0,30),Math.round(e.getBoundingClientRect().height)]).filter(([,h])=>h&&h<44)'),[],'small targets in '+name+' at '+width);}await size(1280);};
 await offline(true);await edit('Finn Archer');await input('Nickname','Finny');await save();await fits('a waiting person');await click('Everyone');await fits('the list offline');await page('Sync');await fits('Sync');

 // Signing out with something that was not sent: first a question, then a file, and then nothing is left.
 await answers(null);await click('Sign out');await wait(has('One change was not sent yet'));await fits('the question');await click('Cancel');await pause(100);assert.ok(await js(has('on this device')));
 await click('Sign out');await wait(has('One change was not sent yet'));await click('Save it in a file');await wait(has('Sign out now?'));const file=path.join(download,'GoreeCloud-Contacts-not-sent.vcf');let text='';for(let i=0;i<50&&!text;i++){text=await fs.readFile(file,'utf8').catch(()=>'');await pause(100);}assert.ok(text.includes('NICKNAME:Finny')&&text.match(/BEGIN:VCARD/g).length===1);
 await js('[...document.querySelectorAll("dialog button")].find(b=>b.textContent==="Sign out").click()');await wait(has('Or start right here'));await second.wait(second.has('Or start right here'));
 box=await kept();assert.equal(box.cards,0);assert.ok(!box.text);assert.equal(await js('localStorage.length+sessionStorage.length'),0);await fits('the first page');

 // Signing in without a connection: the card file is closed, and goes on by itself when the connection is back.
 await click('Sign in');await wait('!!document.querySelector("[name=username]")');await fits('the form');await fill();await click('Sign in');await wait(has('No connection'));await fits('the closed file');await offline(false);await wait(has("You're back online"));await wait('document.querySelectorAll(".entry").length>10');await inStep();
 assert.ok((await kept()).cards>10);await click('Settings');await click('Sign out');await wait(has('Or start right here'));
 // A device that is not one's own: nothing is kept, not even while it is open.
 await click('Sign in');await wait('!!document.querySelector("[name=username]")');await js('document.querySelector(".login .switch input").click()');await fill();await click('Sign in');await wait('document.querySelectorAll(".entry").length>10');await inStep();assert.equal((await kept()).cards,0);assert.ok(!(await kept()).text);
 await reload();await wait(has('Or start right here'));

 // A new version of the app is taken whole, the next time Contacts is opened.
 const old=await js('caches.keys()');state.worker=s=>s.replace(/VERSION="[0-9a-f]+"/,'VERSION="0123456789abcdef"');await js('navigator.serviceWorker.getRegistration().then(r=>r.update()).then(()=>true)');await wait('navigator.serviceWorker.getRegistration().then(r=>!!r.waiting)');assert.ok((await js('caches.keys()')).includes(old[0]));
 await reload();for(let i=0;i<4;i++)await wait('caches.keys().then(k=>k.length===1&&k[0]==="contacts-app-0123456789abcdef")').then(()=>{i=9;},e=>{if(i===3)throw e;});await wait(has('Or start right here'));
 console.log('PASS Chromium, offline: the app and the contacts open with nothing else running, encrypted storage, without an account and later with one, changes that wait and arrive, two devices put together or asked, a broken connection, a refusal, two tabs, seven widths, signing out, signing in without a connection, a borrowed device, a new version.');
}finally{await stop();await fixture.stop().catch(()=>{});await fs.rm(dir,{recursive:true,force:true,maxRetries:12,retryDelay:200});}
