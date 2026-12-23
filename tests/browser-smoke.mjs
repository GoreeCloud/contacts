// Real Chromium UI acceptance against an in-memory synthetic CardDAV fixture.
// No production connection, real credentials, external packages or contact data.
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../web/dist/',import.meta.url));
const dir=await fs.mkdtemp(path.join(os.tmpdir(),'gc-contacts-browser-'));
const download=path.join(dir,'downloads');await fs.mkdir(download);
const browser=process.env.CHROMIUM_BIN;
if(!browser)throw Error('Set CHROMIUM_BIN to an installed Chromium executable.');
const pause=ms=>new Promise(r=>setTimeout(r,ms));
const xml=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
const cards=new Map(), destinationCards=new Map();
const book='/fixture/book/', destinationBook='/fixture/other/';
let revision=0, reports=0, failUid=null, failReport=false, duplicateReport=false, destinationAvailable=true, namesServer=false;
const response=(href,props)=>'<d:response><d:href>'+href+'</d:href><d:propstat><d:prop>'+props+'</d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>';
const multi=s=>'<d:multistatus xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:carddav">'+s+'</d:multistatus>';
const server=http.createServer(async(req,res)=>{
 try{
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
  if(req.url==='/server.json'){if(namesServer)res.writeHead(200,{'Content-Type':'application/json'}).end('{"server":"https://carddav.example"}');else res.writeHead(404).end();return;}
  if(!req.url.startsWith('/dav/')){
   const p=req.url==='/'?'index.html':req.url.slice(1);
   if(!/^[a-zA-Z0-9_.\/-]+$/.test(p)||p.split('/').includes('..')){res.writeHead(404).end();return;}
   const bytes=await fs.readFile(path.join(root,p));res.setHeader('Content-Type',p.endsWith('.js')?'text/javascript':p.endsWith('.css')?'text/css':p.endsWith('.svg')?'image/svg+xml':'text/html');res.end(bytes);return;
  }
  if(req.headers.authorization!=='Basic '+Buffer.from('fixture:fixture-only').toString('base64')||req.headers['x-gc-contacts']!=='1'){res.writeHead(401).end();return;}
  if(req.headers['x-gc-dav-origin']!=='https://carddav.example'){res.writeHead(403).end();return;}
  const href=req.url.slice(4);
  if(req.method==='PROPFIND'&&href==='/fixture/'){res.writeHead(207,{'Content-Type':'application/xml'}).end(multi(response('/fixture/','<d:resourcetype><d:collection/></d:resourcetype>')+response(book,'<d:resourcetype><d:collection/><c:addressbook/></d:resourcetype><d:displayname>Fixture book</d:displayname>')+(destinationAvailable?response(destinationBook,'<d:resourcetype><d:collection/><c:addressbook/></d:resourcetype><d:displayname>Other fixture book</d:displayname>'):'')));return;}
  if(req.method==='REPORT'&&href===book){reports++;if(failReport){res.writeHead(503).end();return;}res.writeHead(207,{'Content-Type':'application/xml'}).end(multi([...(duplicateReport?[...cards,...cards]:cards)].map(([h,c])=>response(h,'<d:getetag>'+c.tag+'</d:getetag><c:address-data>'+xml(c.raw)+'</c:address-data>')).join('')));return;}
  if(href.startsWith(destinationBook)&&href.endsWith('.vcf')&&req.method==='PUT'&&destinationAvailable){
   if(req.headers['if-none-match']!=='*'||destinationCards.has(href)){res.writeHead(412).end();return;}
   let raw='';for await(const chunk of req)raw+=chunk;
   destinationCards.set(href,raw);res.writeHead(201).end();return;
  }
  if(!href.startsWith(book)||!href.endsWith('.vcf')&&!cards.has(href)){res.writeHead(403).end();return;}
  if(req.method==='PUT'){
   const old=cards.get(href);if(old?req.headers['if-match']!==old.tag:req.headers['if-none-match']!=='*'){res.writeHead(412).end();return;}
   let raw='';for await(const chunk of req)raw+=chunk;
   if(failUid&&raw.includes('UID:'+failUid+'\r\n')){res.writeHead(503).end();return;}
   cards.set(href,{raw,tag:'"r'+ ++revision+'"'});res.writeHead(old?204:201).end();return;
  }
  if(req.method==='DELETE'){
   if(req.headers['if-match']!==cards.get(href)?.tag){res.writeHead(412).end();return;}
   cards.delete(href);res.writeHead(204).end();return;
  }
  res.writeHead(405).end();
 }catch{res.writeHead(500).end();}
});
let child, socket;
try{
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const origin='http://127.0.0.1:'+server.address().port;
 child=spawn(browser,['--headless','--disable-gpu','--disable-background-networking','--no-first-run','--remote-debugging-port=0','--user-data-dir='+path.join(dir,'profile'),'about:blank'],{stdio:['ignore','ignore','pipe']});
 let stderr='';child.stderr.on('data',x=>stderr+=x);
 let port;for(let i=0;i<400;i++){const m=stderr.match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)/);if(m){port=m[1];break;}try{const active=(await fs.readFile(path.join(dir,'profile','DevToolsActivePort'),'utf8')).split(/\r?\n/)[0];if(/^\d+$/.test(active)){port=active;break;}}catch(e){if(e.code!=='ENOENT')throw e;}if(child.exitCode!==null)throw Error('Chromium exited: '+stderr.slice(-500));await pause(100);}
 if(!port)throw Error('Chromium DevTools startup timeout: '+stderr.slice(-1200));
 let pages;for(let i=0;i<100;i++){try{pages=await (await fetch('http://127.0.0.1:'+port+'/json/list',{signal:AbortSignal.timeout(1000)})).json();if(pages.some(x=>x.type==='page'))break;}catch{}await pause(100);}if(!pages?.some(x=>x.type==='page'))throw Error('No DevTools page available.');
 socket=new WebSocket(pages.find(x=>x.type==='page').webSocketDebuggerUrl);
 await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve,{once:true});socket.addEventListener('error',reject,{once:true})});
 let next=0;const pending=new Map();
 function cdp(method,params={}){const id=++next;return new Promise((resolve,reject)=>{pending.set(id,{resolve,reject});socket.send(JSON.stringify({id,method,params}));});}
 socket.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);if(m.error)p.reject(Error(m.error.message));else p.resolve(m.result);}if(m.method==='Page.javascriptDialogOpening')cdp('Page.handleJavaScriptDialog',{accept:true}).catch(()=>{});});
 async function js(expression){const r=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;}
 async function wait(expression){for(let i=0;i<100;i++){try{if(await js(expression))return;}catch(e){if(!/Execution context was destroyed|Cannot find context/i.test(e.message))throw e;}await pause(100);}throw Error('Timed out: '+expression);}
 // Controls are found the way a person finds them: by accessible name, visible, and inside a menu only after opening it.
 const PAGE='(()=>{const seen=e=>e.checkVisibility({visibilityProperty:true});const name=e=>{if(e.getAttribute("aria-label"))return e.getAttribute("aria-label");const c=e.cloneNode(true);c.querySelectorAll("[aria-hidden=true]").forEach(x=>x.remove());return c.textContent.trim()};'+
  'const pick=all=>{const v=all.find(seen);if(v)return v;const closed=all.map(e=>[e,e.closest(".menu-panel[hidden]")]).find(([e,m])=>m&&seen(m.previousElementSibling)&&getComputedStyle(e).display!=="none");if(closed)closed[1].previousElementSibling.click();return null};'+
  'const button=l=>pick([...document.querySelectorAll("button")].filter(e=>name(e)===l&&!e.disabled));const label=l=>pick([...document.querySelectorAll("label")].filter(e=>e.textContent.trim().startsWith(l)));const exact=l=>pick([...document.querySelectorAll("label")].filter(e=>name(e)===l));';
 const act=async(find,label,then)=>{await wait('/* '+find+': '+label.replace(/\*/g,'')+' */'+PAGE+'return !!'+find+'('+JSON.stringify(label)+')})()');return js(PAGE+'const e='+find+'('+JSON.stringify(label)+');'+then+'return true})()');};
 const click=label=>act('button',label,'e.click();');
 const input=(label,value)=>act('label',label,'const f=e.querySelector("input,textarea");Object.getOwnPropertyDescriptor(Object.getPrototypeOf(f),"value").set.call(f,'+JSON.stringify(value)+');f.dispatchEvent(new Event("input",{bubbles:true}));');
 const select=(label,value)=>act('label',label,'const f=e.querySelector("select");const o=[...f.options].find(o=>o.value==='+JSON.stringify(value)+'||o.textContent==='+JSON.stringify(value)+');if(!o)throw Error("Missing option");f.value=o.value;f.dispatchEvent(new Event("change",{bubbles:true}));');
 const view=async(text='')=>{await wait('[...document.querySelectorAll(".entry")].some(e=>!e.disabled&&e.textContent.includes('+JSON.stringify(text)+'))');await js('[...document.querySelectorAll(".entry")].find(e=>e.textContent.includes('+JSON.stringify(text)+')).click()');};
 // A row opens the read-only person or group first; editing is a second, explicit step.
 const edit=async text=>{await view(text);await wait('!!document.querySelector(".person")');await click('Edit');await wait('!!document.querySelector("form.editor")');};
 // The app asks in its own box. answers(true|false) presses the matching button from then on; answers(null) leaves the box open.
 const ASKED='document.querySelectorAll("dialog.question").length';
 const answers=v=>js('(()=>{window.reply='+v+';if(window.replies)return true;window.replies=[];new MutationObserver(()=>{const d=document.querySelector("dialog.question[open]");if(!d||window.reply===null||d.dataset.done)return;d.dataset.done=1;const b=[...d.querySelectorAll("button")];replies.push(d.querySelector("h2").textContent);setTimeout(()=>b[window.reply?1:0].click(),30)}).observe(document,{subtree:true,childList:true,attributes:true});return true})()');
 const has=s=>'!!document.body&&document.body.innerText.includes('+JSON.stringify(s)+')';
 await cdp('Page.enable');await cdp('Browser.setDownloadBehavior',{behavior:'allow',downloadPath:download});
 await cdp('Page.navigate',{url:origin});await wait(has('Connect to your address books'));
 await wait('document.querySelector(".brand-icon").complete&&document.querySelector(".brand-icon").naturalWidth===128');
 assert.equal(await js('document.querySelector("link[rel=icon]").getAttribute("href")'),'/assets/contacts-icon.svg');
 assert.equal(await js('getComputedStyle(document.documentElement).getPropertyValue("--gc-brand").trim()'),'#00697A');
 await cdp('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:'dark'}]});
 await wait('getComputedStyle(document.documentElement).getPropertyValue("--gc-brand").trim()==="#8BE7F1"');
 await cdp('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:'light'}]});
 await wait('getComputedStyle(document.documentElement).getPropertyValue("--gc-brand").trim()==="#00697A"');

 await cdp('Emulation.setDeviceMetricsOverride',{width:360,height:800,deviceScaleFactor:1,mobile:false});
 assert.ok(await js('document.documentElement.scrollWidth<=innerWidth'));
 await cdp('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false});
 // A wrong server is refused before anything is sent on, says so in plain words, and keeps what was typed except the password.
 await input('Server','http://carddav.example');await input('Username','fixture');await input('Password','fixture-only');await click('Connect');await wait(has('Enter the address of your CardDAV server'));
 assert.deepEqual(await js('["server","username","password"].map(n=>document.querySelector("[name="+n+"]").value)'),['http://carddav.example','fixture','fixture-only']);
 await input('Server','other.example');await click('Connect');await wait(has('check that the server address is the one this web app is set up for'));assert.equal(await js('document.querySelector("[name=password]").value'),'');
 // When the gateway names its server, nobody types it. A lost connection is told in plain words.
 namesServer=true;await cdp('Page.reload');await wait(has('passes it on to carddav.example'));assert.equal(await js('document.querySelectorAll(".login input").length'),2);
 await cdp('Network.enable');await cdp('Network.emulateNetworkConditions',{offline:true,latency:0,downloadThroughput:-1,uploadThroughput:-1});
 await input('Username','fixture');await input('Password','fixture-only');await click('Connect');await wait(has("Can't reach Contacts. Check your connection and try again."));
 await cdp('Network.emulateNetworkConditions',{offline:false,latency:0,downloadThroughput:-1,uploadThroughput:-1});
 await input('Password','fixture-only');await click('Connect');await wait(has('No matching entries.'));
 assert.ok(await js('document.documentElement.scrollWidth<=innerWidth'));
 await cdp('Emulation.setDeviceMetricsOverride',{width:360,height:800,deviceScaleFactor:1,mobile:false});
 assert.ok(await js('document.documentElement.scrollWidth<=innerWidth'));
 await click('New contact');await wait(has('Create contact'));assert.ok(await js('getComputedStyle(document.querySelector(".list-pane")).display==="none"&&getComputedStyle(document.querySelector(".bar")).display==="none"&&document.documentElement.scrollWidth<=innerWidth'));
 await click('Cancel');await cdp('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false});
 await click('New contact');await input('Name','Synthetic Contact');await input('Email addresses','fixture@example.invalid');await click('Save');await wait(has('Synthetic Contact'));assert.equal(cards.size,1);
 await wait(has('Last updated:'));failReport=true;await click('Refresh');await wait(has("Couldn't update"));assert.ok(await js('!document.querySelector(".entry")'));assert.ok(await js(has('Address book not loaded. Refresh to retry.')));assert.equal(cards.size,1);failReport=false;await click('Refresh');await wait(has('Synthetic Contact'));await wait(has('Last updated:'));
 duplicateReport=true;await click('Refresh');await wait(has("Couldn't update"));assert.ok(await js('!document.querySelector(".entry")'));assert.equal(cards.size,1);duplicateReport=false;await click('Refresh');await wait(has('Synthetic Contact'));
 await click('New group');await input('Name','Synthetic Group');await js('document.querySelector("input[type=checkbox]").click()');await click('Save');await wait('!document.querySelector(".editor")&&!document.querySelector("[role=status]")');assert.equal(cards.size,2);
 const group=[...cards.values()].find(c=>c.raw.includes('X-ADDRESSBOOKSERVER-KIND:group'));assert.match(group.raw,/X-ADDRESSBOOKSERVER-MEMBER:urn:uuid:/);
 await click('Synthetic Group');await wait(has('Synthetic Contact'));
 await click('Everyone');await edit();await input('Name','Updated Contact');await click('Save');await wait(has('Updated Contact'));
 const before=reports;await answers(false);await click('Export address book');await wait(ASKED+'===0&&!document.querySelector("[role=status]")');await pause(200);assert.equal((await fs.readdir(download)).length,0);assert.equal(reports,before);
 await answers(true);await click('Export address book');await wait(has('Export prepared'));
 let file;for(let i=0;i<100;i++){file=(await fs.readdir(download)).find(x=>x.endsWith('.vcf'));if(file)break;await pause(100);}
 assert.ok(file);const data=await fs.readFile(path.join(download,file),'utf8');assert.equal(data.match(/BEGIN:VCARD/g).length,2);assert.match(data,/Updated Contact/);assert.match(data,/X-ADDRESSBOOKSERVER-MEMBER/);
 await click('Settings');await click('Encrypted backup');await input('Backup passphrase','fixture-backup-only');await input('Confirm backup passphrase','mismatch-passphrase');
 assert.ok(await js('[...document.querySelectorAll("button")].find(x=>x.textContent.trim()==="Encrypt and save").disabled'));
 await click('Cancel backup');assert.equal((await fs.readdir(download)).length,1);
 await click('Encrypted backup');await input('Backup passphrase','fixture-backup-only');await input('Confirm backup passphrase','fixture-backup-only');
 // The passphrase boxes are empty before they leave the page, so the browser does not offer to save them as this website's password.
 const hold='(()=>{window.boxes=[...document.querySelectorAll("input[type=password]")];return boxes.length>0&&boxes.every(i=>i.value)})()',emptied='boxes.every(i=>!i.isConnected&&!i.value)';assert.ok(await js(hold));
 const encryptedBefore=reports;await click('Encrypt and save');await wait(has('Encrypted backup prepared'));assert.ok(await js(emptied));
 let backup;for(let i=0;i<100;i++){backup=(await fs.readdir(download)).find(x=>x.endsWith('.gccbackup'));if(backup)break;await pause(100);}
 assert.ok(backup);assert.ok(reports>encryptedBefore);const encrypted=await fs.readFile(path.join(download,backup));assert.ok(!encrypted.includes(Buffer.from('Updated Contact')));
 const {open:openBackup}=await import('../web/src/offline-envelope.js');assert.equal(new TextDecoder().decode(await openBackup(new Uint8Array(encrypted),'fixture-backup-only')),data);
 assert.equal(cards.size,2);
 await cdp('DOM.enable');
 async function chooseBackup(){const dom=await cdp('DOM.getDocument');const {nodeId}=await cdp('DOM.querySelector',{nodeId:dom.root.nodeId,selector:'#encrypted-recovery-file'});assert.ok(nodeId);await cdp('DOM.setFileInputFiles',{nodeId,files:[path.join(download,backup)]});await wait(has('Backup selected.'));}
 await chooseBackup();await input('Recovery passphrase','wrong-passphrase');assert.ok(await js(hold));await click('Unlock and review');await wait(has('wrong passphrase or damaged file'));assert.ok(await js(emptied));assert.equal(cards.size,2);
 await chooseBackup();await input('Recovery passphrase','fixture-backup-only');await click('Unlock and review');await wait(has('What is in this backup'));await wait(has('Nobody is missing. Everyone in this backup is already in Fixture book.'));assert.ok(!await js(has("can't be recovered"))&&!await js(has('Restore missing people')));assert.ok(await js(has('Already here')));
 assert.equal(cards.size,2);await click('Close backup');
 // Simulate an independently deleted group in the synthetic server, never a real contact.
 const missingGroup=[...cards].find(([,c])=>c.raw.includes('X-ADDRESSBOOKSERVER-KIND:group'));assert.ok(missingGroup);cards.delete(missingGroup[0]);
 const memberBefore=[...cards.values()][0];const originalTag=memberBefore.tag,originalRaw=memberBefore.raw;
 await chooseBackup();await input('Recovery passphrase','fixture-backup-only');await click('Unlock and review');await wait('!!document.querySelector("[aria-label^=\'Restore group: Synthetic\']")');
 await click('Close backup');assert.equal(cards.size,1);
 await chooseBackup();await input('Recovery passphrase','fixture-backup-only');await click('Unlock and review');await wait('!!document.querySelector("[aria-label^=\'Restore group: Synthetic\']")');memberBefore.tag='"group-recovery-external-change"';
 await click('Restore group: Synthetic Group');await wait(has('Contact changed elsewhere'));assert.equal(cards.size,1);memberBefore.tag=originalTag;
 await chooseBackup();await input('Recovery passphrase','fixture-backup-only');await click('Unlock and review');await wait('!!document.querySelector("[aria-label^=\'Restore group: Synthetic\']")');
 await click('Restore group: Synthetic Group');await wait(has('Group restored and verified.'));assert.equal(cards.size,2);assert.equal(memberBefore.tag,originalTag);assert.equal(memberBefore.raw,originalRaw);assert.equal([...cards.values()].find(c=>c.raw.includes('X-ADDRESSBOOKSERVER-KIND:group')).raw,group.raw);
 await click('Done');await click('Everyone');
 await edit();
 const entry=[...cards].find(([,v])=>v.raw.includes('Updated Contact'));entry[1].tag='"external-change"';await click('Move to Trash');await wait(has('Contact changed elsewhere'));assert.equal(cards.size,2);await click('Cancel');await click('Refresh');await wait(has('Updated Contact'));await view();await click('Move to Trash');await wait('!document.querySelector(".editor")&&!document.querySelector(".entry")&&!document.querySelector("[role=status]")');assert.equal(cards.size,2);
 assert.match(cards.get(entry[0]).raw,/X-GOREECLOUD-TRASHED:TRUE/);assert.equal(group.raw,[...cards.values()].find(c=>c.raw.includes('X-ADDRESSBOOKSERVER-KIND:group')).raw);
 await click('Trash');await wait(has('Updated Contact'));await view();await click('Restore from Trash');await wait('!document.querySelector(".editor")&&!!document.querySelector(".entry")&&!document.querySelector("[role=status]")');assert.doesNotMatch(cards.get(entry[0]).raw,/X-GOREECLOUD-TRASHED/);
 await view();await click('Move to Trash');await wait('!document.querySelector(".editor")&&!document.querySelector(".entry")&&!document.querySelector("[role=status]")');await click('Trash');await wait(has('Updated Contact'));await view();
 await answers(false);await click('Delete permanently');await pause(300);assert.equal(cards.size,2);await answers(true);await click('Delete permanently');await wait('!document.querySelector(".editor")&&!document.querySelector("[role=status]")');assert.equal(cards.size,1);await click('Everyone');
 await click('Settings');await chooseBackup();await input('Recovery passphrase','fixture-backup-only');await click('Unlock and review');await wait(has('1 person is missing from Fixture book. 0 already here.'));
 assert.equal(cards.size,1);await click('Close backup');assert.equal(cards.size,1);
 await chooseBackup();await input('Recovery passphrase','fixture-backup-only');await click('Unlock and review');await wait(has('1 person is missing from Fixture book. 0 already here.'));await click('Restore missing people');await wait(has('Done: 1 added'));assert.equal(cards.size,2);
 assert.match([...cards.values()].find(v=>v.raw.includes('Updated Contact')).raw,/FN:Updated Contact/);await click('Done');await click('Everyone');
 await edit();await click('Move to Trash');await wait('!document.querySelector(".editor")&&!document.querySelector("[role=status]")');await click('Trash');await wait(has('Updated Contact'));await view();await click('Delete permanently');await wait('!document.querySelector(".editor")&&!document.querySelector("[role=status]")');assert.equal(cards.size,1);await click('Everyone');
 // Select an actual UTF-8 vCard file using Chromium's file-input protocol.
 const vcf=path.join(dir,'fixture-import.vcf');
 await fs.writeFile(vcf,'BEGIN:VCARD\r\nVERSION:3.0\r\nUID:fixture-import\r\nFN:Élodie Example\r\nN:Example;Élodie;;;\r\nEMAIL:fixture@example.invalid\r\nTEL;TYPE=HOME:+1 (205) 555-0100\r\nNOTE:private fixture\r\nEND:VCARD\r\n');
 await cdp('DOM.enable');
 async function chooseFile(){const dom=await cdp('DOM.getDocument');const {nodeId}=await cdp('DOM.querySelector',{nodeId:dom.root.nodeId,selector:'#single-file'});assert.ok(nodeId);await cdp('DOM.setFileInputFiles',{nodeId,files:[vcf]});await wait(has('Import contact?'));}
 await chooseFile();await click('Cancel import');assert.equal(cards.size,1);
 await chooseFile();await click('Import contact');await wait(has('Contact imported.'));assert.equal(cards.size,2);
 assert.ok([...cards.values()].some(v=>v.raw.includes('NOTE:private fixture')));
 await chooseFile();await click('Import contact');await wait(has('This contact is already in the address book'));assert.equal(cards.size,2);await click('Cancel import');
 await input('Search contacts','elodie');await wait(has('Élodie Example'));assert.equal(await js('document.querySelectorAll(".entry").length'),1);
 await input('Search contacts','2055550100');await wait(has('Élodie Example'));assert.equal(await js('document.querySelectorAll(".entry").length'),1);
 await input('Search contacts','private fixture');await wait(has('No matching entries.'));
 await input('Search contacts','');
 await click('New contact');await input('Name','Zed Example');await input('Email addresses','FIXTURE@example.invalid');await click('Save');await wait('!document.querySelector(".editor")&&!document.querySelector("[role=status]")');
 const selectMode=value=>select('Show',value);
 await selectMode('duplicates');await wait(has('Possible matches')+'||'+has('possible matches'));assert.equal(await js('document.querySelectorAll(".entry").length'),2);
 await selectMode('phone');await wait('document.querySelectorAll(".entry").length===1');assert.ok(await js(has('Élodie Example')));
 await selectMode('any');await wait('document.querySelectorAll(".entry").length===2');
 await edit('Élodie Example');
 await input('Nickname','Ellie');await input('Job title','Engineer');await input('Websites','https://example.invalid');await input('Birthday','2000-02-29');await input('Anniversary','2020-01-01');
 const toggle=label=>act('exact',label,'e.querySelector("input[type=checkbox]").click();');
 await toggle('Favorite contact');await click('Save');await wait('!document.querySelector(".editor")&&!document.querySelector("[role=status]")');
 await click('Favorites');await wait('document.querySelectorAll(".entry").length===1');assert.ok(await js(has('Élodie Example')));
 await edit();await toggle('Archive contact');await click('Save');await wait('!document.querySelector(".editor")&&!document.querySelector("[role=status]")');
 const archived=[...cards.values()].find(v=>v.raw.includes('UID:fixture-import'));assert.match(archived.raw,/X-GOREECLOUD-ARCHIVED:TRUE/);assert.match(archived.raw,/X-GOREECLOUD-FAVORITE:TRUE/);assert.match(archived.raw,/BDAY:2000-02-29/);assert.match(archived.raw,/X-GOREECLOUD-ANNIVERSARY:2020-01-01/);assert.match(archived.raw,/NOTE:private fixture/);
 await click('Everyone');await wait('document.querySelectorAll(".entry").length===1');assert.ok(!await js('document.querySelector(".entry").textContent.includes("Élodie Example")'));
 await click('Archived');await wait('document.querySelectorAll(".entry").length===1');await edit();await toggle('Archive contact');await click('Save');await wait('!document.querySelector(".editor")&&!document.querySelector("[role=status]")');assert.equal(cards.size,3);
 assert.ok(![...cards.values()].find(v=>v.raw.includes('UID:fixture-import')).raw.includes('X-GOREECLOUD-ARCHIVED:TRUE'));
 await click('Favorites');await wait('document.querySelectorAll(".entry").length===1');assert.ok(await js(has('Élodie Example')));
 await edit();
 await click('Add address');await input('Street','123 Main; Unit 4');await input('City / locality','Fixture Town');await input('Postal code','12345');await input('Country','US');
 const selectDetail=async(label,value)=>js('(()=>{const l=[...document.querySelectorAll("label")].find(e=>e.textContent.startsWith('+JSON.stringify(label)+'));const e=l.querySelector("select");e.value='+JSON.stringify(value)+';e.dispatchEvent(new Event("change",{bubbles:true}));return true})()');
 await selectDetail('Address type','home');
 await selectDetail('Phone type','CELL');await click('Add phone number');await input('Phone numbers 2','5550102');
 await js('(()=>{const labels=[...document.querySelectorAll("label")].filter(e=>e.textContent.startsWith("Phone type"));const e=labels[1].querySelector("select");e.value="WORK";e.dispatchEvent(new Event("change",{bubbles:true}));return true})()');
 // Only one phone number is the preferred one.
 const stars=()=>js('[...document.querySelectorAll("label.prefer")].filter(l=>l.textContent.includes("phone")).map(l=>l.querySelector("input").checked)'),star=i=>js('[...document.querySelectorAll("label.prefer")].filter(l=>l.textContent.includes("phone"))['+i+'].querySelector("input").click()');
 await star(1);assert.deepEqual(await stars(),[false,true]);await star(0);assert.deepEqual(await stars(),[true,false]);await star(0);assert.deepEqual(await stars(),[false,false]);
 await selectDetail('Email type','WORK');
 await js('document.querySelector(".name-details summary").click()');
 await input('First name','Élodie');await input('Last name','Example');
 await toggle('Preferred email');


 await click('Add relationship');await selectDetail('Relationship type','parent');await input('Related person','Fixture Parent');
 await click('Save');await wait('!document.querySelector(".editor")&&!document.querySelector("[role=status]")');
 const detailCard=()=>[...cards.values()].find(v=>v.raw.includes('UID:fixture-import')).raw;
 assert.match(detailCard(),/TEL;TYPE=CELL:/);assert.match(detailCard(),/TEL;TYPE=WORK:5550102/);assert.match(detailCard(),/EMAIL;TYPE=WORK,PREF:fixture@example.invalid/);assert.match(detailCard(),/N:Example;Élodie;;;/);
 assert.match(detailCard(),/ADR;TYPE=HOME:;;123 Main\\; Unit 4;Fixture Town;;12345;US/);assert.match(detailCard(),/X-GOREECLOUD-RELATED;TYPE=parent:Fixture Parent/);
 await edit();await input('City / locality','Updated Town');await click('Remove relationship');await click('Save');await wait('!document.querySelector(".editor")&&!document.querySelector("[role=status]")');
 assert.match(detailCard(),/Updated Town/);assert.doesNotMatch(detailCard(),/X-GOREECLOUD-RELATED/);assert.match(detailCard(),/X-GOREECLOUD-FAVORITE:TRUE/);assert.match(detailCard(),/NOTE:private fixture/);
 await edit();await click('Remove address');await click('Save');await wait('!document.querySelector(".editor")&&!document.querySelector("[role=status]")');assert.doesNotMatch(detailCard(),/ADR;TYPE=HOME/);
 // Synthetic, tiny PNG bytes used only to test actual browser image selection.
 const photoFile=path.join(dir,'fixture-photo.png');
 await fs.writeFile(photoFile,Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=','base64'));
 async function choosePhoto(){const dom=await cdp('DOM.getDocument');const {nodeId}=await cdp('DOM.querySelector',{nodeId:dom.root.nodeId,selector:'#contact-photo'});assert.ok(nodeId);await cdp('DOM.setFileInputFiles',{nodeId,files:[photoFile]});await wait('!!document.querySelector(".photo-editor img")&&document.querySelector(".photo-editor img").naturalWidth===1');}
 await edit();
 const beforePhoto=detailCard();await choosePhoto();assert.equal(detailCard(),beforePhoto);await click('Cancel');assert.equal(detailCard(),beforePhoto);
 await edit();await choosePhoto();await click('Save');
 await wait('!document.querySelector(".editor")&&!!document.querySelector(".entry .avatar img")&&document.querySelector(".entry .avatar img").naturalWidth===1');
 assert.match(detailCard(),/PHOTO;ENCODING=b;TYPE=JPEG:/);
 await click('Settings');await wait(has('Appearance'));
 await js('(()=>{const e=[...document.querySelectorAll("label")].find(l=>l.textContent.startsWith("Theme")).querySelector("select");e.value="dark";e.dispatchEvent(new Event("change",{bubbles:true}));return true})()');
 await wait('getComputedStyle(document.documentElement).getPropertyValue("--gc-brand").trim()==="#8BE7F1"');
 await toggle('Show photos in the list');await toggle('Show details under names');await click('Done');
 await wait('!!document.querySelector(".entry")&&!document.querySelector(".entry .avatar img")&&!document.querySelector(".entry small")');
 await click('Settings');await toggle('Show photos in the list');await toggle('Show details under names');await click('Done');
 await wait('!!document.querySelector(".entry .avatar img")&&document.querySelector(".entry .avatar img").naturalWidth===1&&!!document.querySelector(".entry small")');

 assert.match(detailCard(),/NOTE:private fixture/);
 // Sharing: saved fields only, cancellation creates no file, selected export omits private properties.
 await edit();
 await click('Prepare contact share');await click('Cancel sharing');assert.equal((await fs.readdir(download)).filter(x=>x.endsWith('.vcf')).length,1);
 await click('Prepare contact share');await toggle('Include email addresses');await click('Export selected fields');await wait(has('Selected contact fields exported.'));
 let shared;for(let i=0;i<100;i++){shared=(await fs.readdir(download)).find(x=>x==='GoreeCloud-Contact.vcf');if(shared)break;await pause(100);}
 assert.ok(shared);const minimal=await fs.readFile(path.join(download,shared),'utf8');assert.match(minimal,/FN:Élodie Example/);assert.match(minimal,/EMAIL:fixture@example.invalid/);assert.doesNotMatch(minimal,/UID:fixture-import|NOTE:|BDAY:|ADR:|TEL:|PHOTO|X-GOREECLOUD/);assert.equal(cards.size,3);
 await click('Remove photo');await click('Save');await wait('!document.querySelector(".editor")&&!document.querySelector(".entry .avatar img")&&!document.querySelector("[role=status]")');assert.doesNotMatch(detailCard(),/PHOTO/);
 const bulk=path.join(dir,'fixture-bulk.vcf');
 const makeFixture=(id,name)=>'BEGIN:VCARD\r\nVERSION:3.0\r\nUID:'+id+'\r\nFN:'+name+'\r\nN:'+name+';;;;\r\nEND:VCARD\r\n';
 async function chooseBulk(){const dom=await cdp('DOM.getDocument');const {nodeId}=await cdp('DOM.querySelector',{nodeId:dom.root.nodeId,selector:'#bulk-file'});assert.ok(nodeId);await cdp('DOM.setFileInputFiles',{nodeId,files:[bulk]});await wait(has('Import contacts?'));}
 await fs.writeFile(bulk,makeFixture('fixture-import','Existing Name')+makeFixture('bulk-new','New Batch'));
 await chooseBulk();await wait(has('1 already in this book'));await click('Cancel bulk import');assert.equal(cards.size,3);
 await chooseBulk();await click('Import 1 new');await wait(has('Done: 1 added, 1 already here'));assert.equal(cards.size,4);assert.match(detailCard(),/FN:Élodie Example/);
 await fs.writeFile(bulk,makeFixture('bulk-first','First')+makeFixture('bulk-failure','Failure')+makeFixture('bulk-last','Last'));
 failUid='bulk-failure';await chooseBulk();await click('Import 3 new');await wait(has('Stopped: 1 added, 1 may not have been added, 1 not tried'));failUid=null;
 assert.equal(cards.size,5);assert.ok([...cards.values()].some(v=>v.raw.includes('UID:bulk-first')));assert.ok(![...cards.values()].some(v=>v.raw.includes('UID:bulk-last')));
 await click('Everyone');
 await edit('Élodie Example');
 const original=detailCard(), count=cards.size;
 await click('Duplicate contact fields');await click('Cancel transfer');assert.equal(cards.size,count);assert.equal(detailCard(),original);
 await click('Duplicate contact fields');await click('Create copy');await wait(has('Contact copy created.'));assert.equal(cards.size,count+1);assert.equal(detailCard(),original);
 const copy=[...cards.values()].find(v=>v.raw.includes('FN:Élodie Example')&&!v.raw.includes('UID:fixture-import'));
 assert.ok(copy);assert.doesNotMatch(copy.raw,/NOTE:|PHOTO|X-GOREECLOUD/);
 await edit('Élodie Example');await click('Combine contact methods');
 await js('(()=>{const e=[...document.querySelectorAll("label")].find(l=>l.textContent.startsWith("Receiving contact")).querySelector("select");const o=[...e.options].find(o=>o.textContent==="New Batch");e.value=o.value;e.dispatchEvent(new Event("change",{bubbles:true}));return true})()');
 await click('Add methods');await wait(has('Contact methods combined. Source retained.'));assert.equal(cards.size,count+1);assert.equal(detailCard(),original);
 assert.match([...cards.values()].find(v=>v.raw.includes('UID:bulk-new')).raw,/EMAIL;TYPE=WORK:fixture@example.invalid/);
 await edit('Élodie Example');
 await click('Duplicate contact fields');
 const chooseDestination=()=>js('(()=>{const e=[...document.querySelectorAll("label")].find(l=>l.textContent.startsWith("Destination address book")).querySelector("select");const o=[...e.options].find(o=>o.textContent==="Other fixture book");e.value=o.value;e.dispatchEvent(new Event("change",{bubbles:true}));return true})()');
 await chooseDestination();destinationAvailable=false;await click('Create copy');await wait(has('Unsupported destination'));assert.equal(destinationCards.size,0);assert.equal(detailCard(),original);
 destinationAvailable=true;await click('Create copy');await wait(has('Contact copy created in destination address book.'));assert.equal(destinationCards.size,1);assert.equal(cards.size,count+1);assert.equal(detailCard(),original);
 const crossCopy=[...destinationCards.values()][0];assert.match(crossCopy,/FN:Élodie Example/);assert.doesNotMatch(crossCopy,/UID:fixture-import|NOTE:|PHOTO|X-GOREECLOUD/);
 await click('Settings');await toggle('Compact list');await click('Done');
 assert.ok(await js('document.querySelector(".directory-panel").classList.contains("compact-directory")'));
 assert.ok(await js('document.querySelector(".entry").getBoundingClientRect().height>=48'));
 await select('Jump to section','N');
 assert.ok(await js('document.activeElement.classList.contains("entry")&&document.activeElement.textContent.includes("New Batch")'));
 await click('Settings');await toggle('Compact list');await click('Done');
 assert.ok(await js('!document.querySelector(".directory-panel").classList.contains("compact-directory")'));
 // Bulk management: verify all revisions first, no writes on stale selection, then bounded partial outcomes.
 await click('Manage contacts');await click('Select first 25');await click('Review selection');await click('Back to selection');await click('Cancel management');
 const bulkBefore=[...cards].map(([h,c])=>[h,c.raw]);
 await click('Manage contacts');await toggle('First');await toggle('New Batch');await click('Review selection');
 const stale=[...cards.values()].find(v=>v.raw.includes('UID:bulk-new'));stale.tag='"bulk-external"';
 await click('Confirm changes');await wait(has('Contact changed elsewhere'));assert.deepEqual([...cards].map(([h,c])=>[h,c.raw]),bulkBefore);
 await click('Refresh');await wait(has('Last updated:'));
 await click('Manage contacts');await toggle('First');await toggle('New Batch');await click('Review selection');
 failUid='bulk-new';await click('Confirm changes');await wait(has('Stopped: 1 changed, 1 may not have been changed'));failUid=null;
 assert.match([...cards.values()].find(v=>v.raw.includes('UID:bulk-first')).raw,/X-GOREECLOUD-FAVORITE:TRUE/);
 assert.doesNotMatch(stale.raw,/X-GOREECLOUD-FAVORITE/);
 await click('Manage contacts');await toggle('First');await toggle('New Batch');await click('Review selection');await click('Confirm changes');await wait(has('Done: 1 changed, 1 already set'));
 assert.match([...cards.values()].find(v=>v.raw.includes('UID:bulk-new')).raw,/X-GOREECLOUD-FAVORITE:TRUE/);
 await click('Manage contacts');await js('(()=>{const e=[...document.querySelectorAll("label")].find(l=>l.textContent.startsWith("Action")).querySelector("select");e.value="archive";e.dispatchEvent(new Event("change",{bubbles:true}));return true})()');await toggle('First');await click('Review selection');await click('Confirm changes');await wait(has('Done: 1 changed'));
 assert.match([...cards.values()].find(v=>v.raw.includes('UID:bulk-first')).raw,/X-GOREECLOUD-ARCHIVED:TRUE/);assert.equal(cards.size,count+1);
 // Restore archived and trashed contacts with original archive state preserved.
 await click('Archived');await click('Manage contacts');await toggle('First');await click('Review selection');await click('Confirm changes');await wait(has('Done: 1 changed'));
 assert.doesNotMatch([...cards.values()].find(v=>v.raw.includes('UID:bulk-first')).raw,/X-GOREECLOUD-ARCHIVED:TRUE/);
 const restored=[...cards.values()].find(v=>v.raw.includes('UID:bulk-first'));restored.raw=restored.raw.replace('END:VCARD','X-GOREECLOUD-ARCHIVED:TRUE\r\nX-GOREECLOUD-TRASHED:TRUE\r\nEND:VCARD');restored.tag='"trash-fixture"';
 await click('Refresh');await wait(has('Last updated:'));await click('Trash');await click('Manage contacts');await toggle('First');await click('Review selection');await click('Confirm changes');await wait(has('Done: 1 changed'));
 const restoredResult=[...cards.values()].find(v=>v.raw.includes('UID:bulk-first'));assert.doesNotMatch(restoredResult.raw,/X-GOREECLOUD-TRASHED:TRUE/);assert.match(restoredResult.raw,/X-GOREECLOUD-ARCHIVED:TRUE/);
 await click('Everyone');await edit('New Batch');await input('Name','Unsaved conflict draft');
 const conflictEntry=[...cards.values()].find(v=>v.raw.includes('UID:bulk-new'));conflictEntry.raw=conflictEntry.raw.replace('FN:New Batch','FN:Server Batch');conflictEntry.tag='"edit-conflict"';
 await click('Save');await wait(has('Your draft is retained'));assert.ok(await js('[...document.querySelectorAll("button")].find(b=>b.textContent==="Save").disabled'));assert.ok(await js('[...document.querySelectorAll("input")].some(e=>e.value==="Unsaved conflict draft")'));
 await click('Check server version');await wait(has('Server name: Server Batch'));await click('Discard draft and load server version');await wait(has('Server version loaded'));assert.ok(await js('[...document.querySelectorAll("input")].some(e=>e.value==="Server Batch")'));
 await input('Name','New Batch');await click('Save');await wait('!document.querySelector(".editor")&&!document.querySelector("[role=status]")');assert.match([...cards.values()].find(v=>v.raw.includes('UID:bulk-new')).raw,/FN:New Batch/);
 // Bulk group membership changes only the selected group; stale group revision is rejected.
 await click('Everyone');await click('Manage contacts');
 const chooseManageAction=value=>js('(()=>{const e=[...document.querySelectorAll("label")].find(l=>l.textContent.startsWith("Action")).querySelector("select");e.value='+JSON.stringify(value)+';e.dispatchEvent(new Event("change",{bubbles:true}));return true})()');
 const chooseGroup=()=>js('(()=>{const e=[...document.querySelectorAll("label")].find(l=>l.textContent.startsWith("Target group")).querySelector("select");const o=[...e.options].find(o=>o.textContent==="Synthetic Group");e.value=o.value;e.dispatchEvent(new Event("change",{bubbles:true}));return true})()');
 await chooseManageAction('group-add');await chooseGroup();await toggle('New Batch');await click('Review selection');
 const groupRecord=[...cards.values()].find(v=>v.raw.includes('FN:Synthetic Group'));const oldGroupRaw=groupRecord.raw;groupRecord.tag='"external-group"';
 await click('Confirm changes');await wait(has('Contact changed elsewhere'));assert.equal(groupRecord.raw,oldGroupRaw);
 await click('Refresh');await wait(has('Last updated:'));const contactsBefore=[...cards].filter(([,v])=>!v.raw.includes('FN:Synthetic Group')).map(([h,v])=>[h,v.raw,v.tag]);
 await click('Manage contacts');await chooseManageAction('group-add');await chooseGroup();await toggle('New Batch');await click('Review selection');await click('Confirm changes');await wait(has('Done: 1 changed'));
 const changedGroup=[...cards.values()].find(v=>v.raw.includes('FN:Synthetic Group'));assert.match(changedGroup.raw,/X-ADDRESSBOOKSERVER-MEMBER:urn:uuid:bulk-new/);assert.deepEqual([...cards].filter(([,v])=>!v.raw.includes('FN:Synthetic Group')).map(([h,v])=>[h,v.raw,v.tag]),contactsBefore);
 await click('Manage contacts');await chooseManageAction('group-remove');await chooseGroup();await toggle('New Batch');await click('Review selection');await click('Confirm changes');await wait(has('Done: 1 changed'));
 assert.doesNotMatch([...cards.values()].find(v=>v.raw.includes('FN:Synthetic Group')).raw,/X-ADDRESSBOOKSERVER-MEMBER:urn:uuid:bulk-new/);
 // The person view: what is shown, which links it makes, and one-tap changes that touch nothing else.
 const linked=[...cards].find(([,v])=>v.raw.includes('UID:bulk-new'));
 linked[1].raw=linked[1].raw.replace('END:VCARD','TEL;TYPE=CELL,PREF:+1 (205) 555-0142\r\nTEL;TYPE=FAX:2055550143\r\nTEL:ext. 12\r\nEMAIL:odd?bcc=x@example.invalid\r\nURL:https://example.invalid/page\r\nURL:javascript:alert(1)\r\nNOTE:<img src=x onerror=alert(1)>\r\nEND:VCARD');linked[1].tag='"linked"';
 await click('Refresh');await view('New Batch');await wait(has('Mobile, preferred'));
 assert.deepEqual(await js('[...document.querySelectorAll(".person a")].map(a=>a.getAttribute("href"))'),['tel:+12055550142','sms:+12055550142','mailto:fixture@example.invalid','tel:+12055550100','tel:5550102','tel:+12055550142','mailto:fixture@example.invalid','mailto:odd%3Fbcc%3Dx@example.invalid','https://example.invalid/page']);
 assert.ok(await js(has('javascript:alert(1)')));assert.ok(await js(has('<img src=x onerror=alert(1)>')));assert.equal(await js('document.querySelectorAll(".person .note img").length'),0);
 assert.equal(await js('document.querySelector(".person a[target]").rel'),'noopener noreferrer');
 assert.equal(await js('document.querySelector(".entry[aria-current=true]").textContent.includes("New Batch")'),true);
 const untouched=()=>[...cards].filter(([h])=>h!==linked[0]).map(([h,c])=>[h,c.raw,c.tag]);const others=untouched(),plain=cards.get(linked[0]).raw.replace(/\r\n[ \t]/g,'').split('\r\n').filter(l=>!l.startsWith('X-GOREECLOUD-FAVORITE'));
 const flags=()=>cards.get(linked[0]).raw.replace(/\r\n[ \t]/g,'').split('\r\n');
 assert.ok(flags().includes('X-GOREECLOUD-FAVORITE:TRUE'));await click('Remove from favorites');await wait('!!document.querySelector("[aria-label=\'Add to favorites\']")&&!document.querySelector("[role=status]")');assert.deepEqual(flags(),plain);
 await click('Add to favorites');await wait('!!document.querySelector("[aria-label=\'Remove from favorites\']")&&!document.querySelector("[role=status]")');assert.ok(flags().includes('X-GOREECLOUD-FAVORITE:TRUE'));assert.deepEqual(untouched(),others);
 cards.get(linked[0]).tag='"star-conflict"';const guarded=cards.get(linked[0]).raw;await click('Remove from favorites');await wait(has('Contact changed elsewhere'));assert.equal(cards.get(linked[0]).raw,guarded);await click('Refresh');await wait('!document.querySelector("[role=status]")');
 await click('Archive');await wait('!!document.querySelector(".person .tag")&&!document.querySelector("[role=status]")');await click('Return from archive');await wait('!document.querySelector(".person .tag")&&!document.querySelector("[role=status]")');assert.ok(!flags().includes('X-GOREECLOUD-ARCHIVED:TRUE'));
 await click('Share');await wait(has('The file always has the name, New Batch'));await click('Cancel sharing');
 // Letters in order, arrow keys between rows, Escape closes a menu and returns to its button.
 assert.deepEqual(await js('[...document.querySelectorAll(".list-scroll h3")].map(e=>e.textContent)'),await js('[...new Set([...document.querySelectorAll(".entry strong")].map(e=>e.textContent.normalize("NFKD")[0].toUpperCase()))]'));
 await js('document.querySelector(".entry").focus()');for(const type of ['keyDown','keyUp'])await cdp('Input.dispatchKeyEvent',{type,key:'ArrowDown',code:'ArrowDown',windowsVirtualKeyCode:40});
 assert.equal(await js('document.activeElement===document.querySelectorAll(".entry")[1]'),true);
 await click('More');await wait('!!document.querySelector(".list-head .menu-panel:not([hidden])")');for(const type of ['keyDown','keyUp'])await cdp('Input.dispatchKeyEvent',{type,key:'Escape',code:'Escape',windowsVirtualKeyCode:27});
 await wait('!document.querySelector(".menu-panel:not([hidden])")');assert.equal(await js('document.activeElement.getAttribute("aria-label")'),'More');
 // Every width: nothing wider than the window. On a phone the list and the person are separate pages.
 for(const width of [320,390,719,720,900,1119,1120,1600]){await cdp('Emulation.setDeviceMetricsOverride',{width,height:800,deviceScaleFactor:1,mobile:false});assert.ok(await js('document.documentElement.scrollWidth<=innerWidth'),'overflow at '+width);assert.deepEqual(await js('[...document.querySelectorAll(".rail nav,.list-head,.search-row,.list-scroll,.pane,.bar")].filter(e=>e.checkVisibility()&&e.scrollWidth>e.clientWidth).map(e=>e.className||e.tagName)'),[],'hidden sideways content at '+width);}
 await cdp('Emulation.setDeviceMetricsOverride',{width:390,height:800,deviceScaleFactor:1,mobile:false});
 assert.ok(await js('!document.querySelector(".list-pane").checkVisibility()&&!document.querySelector(".bar").checkVisibility()&&!document.querySelector(".rail").checkVisibility()&&document.querySelector(".person").checkVisibility()'));
 await click('Back to list');await wait('document.querySelector(".list-pane").checkVisibility()&&document.querySelector(".bar").checkVisibility()');assert.ok(await js('document.activeElement.classList.contains("entry")&&document.activeElement.textContent.includes("New Batch")'));
 await view('New Batch');await wait('document.activeElement.id==="person-name"');await click('Back to list');
 await click('Groups');await view('Synthetic Group');await wait(has('Nobody is in this group yet'));await click('Back to list');await click('People');
 await cdp('Emulation.setDeviceMetricsOverride',{width:1280,height:900,deviceScaleFactor:1,mobile:false});
 // An unsaved draft is never lost without asking: not by Cancel, not by the browser's Back button.
 const NARROW={width:390,height:800,deviceScaleFactor:1,mobile:false},WIDE={width:1280,height:900,deviceScaleFactor:1,mobile:false};
 const kept='[...document.querySelectorAll("input")].some(e=>e.value==="Unsaved name")';
 await click('Everyone');await edit('New Batch');await wait('document.activeElement.textContent==="Edit contact"');await input('Name','Unsaved name');await answers(false);
 await click('Cancel');assert.ok(await js(kept));await js('history.back()');await pause(300);assert.ok(await js(kept));
 await answers(true);await js('history.back()');await wait('!document.querySelector(".editor")');assert.ok(!await js(has('Unsaved name')));
 // The box: named, "no" first and focused, and Escape, the browser's Back and a click beside it all mean no.
 await answers(null);
 for(const no of [()=>cdp('Input.dispatchKeyEvent',{type:'keyDown',key:'Escape',code:'Escape',windowsVirtualKeyCode:27}),()=>js('history.back()'),()=>js('document.querySelector("dialog.question").click()'),()=>click('Cancel')]){
  await click('Move to Trash');await wait(ASKED+'===1');
  assert.deepEqual(await js('(()=>{const d=document.querySelector("dialog.question");return [d.matches(":modal"),document.getElementById(d.getAttribute("aria-labelledby")).textContent,document.activeElement.textContent,!!document.getElementById(d.getAttribute("aria-describedby")).textContent]})()'),[true,'Move New Batch to Trash?','Cancel',true]);
  await no();await wait(ASKED+'===0');await pause(150);assert.ok(await js('!!document.querySelector(".person")&&document.activeElement!==document.body'));}
 assert.ok(![...cards.values()].some(c=>c.raw.includes('UID:bulk-new')&&c.raw.includes('TRASHED')));await answers(true);
 // On a phone, Back goes from editing to the person, then to the list, and only then would leave.
 await cdp('Emulation.setDeviceMetricsOverride',NARROW);await wait('document.querySelector(".person").checkVisibility()');await click('Edit');await wait('!!document.querySelector("form.editor")');
 await js('history.back()');await wait('!document.querySelector(".editor")&&document.querySelector(".person").checkVisibility()');await js('history.back()');await wait('!document.querySelector(".person")&&document.querySelector(".list-pane").checkVisibility()');
 await click('Settings');await wait(has('Appearance'));await js('history.back()');await wait('document.querySelector(".list-pane")?.checkVisibility()');assert.ok(await js('!JSON.stringify(history.state).includes("bulk")&&!location.href.includes("bulk")&&!location.hash'));
 // Firefox on Android puts its address bar over the bottom of the window. The bar stays inside the part of the page that is visible.
 await js('document.querySelector("main").style.height="700px"');assert.deepEqual(await js('(()=>{const b=document.querySelector(".bar").getBoundingClientRect(),x=b.x+b.width/8,y=b.y+b.height/2;return [b.bottom<=700,b.top>600,document.elementFromPoint(x,y).closest("button").textContent]})()'),[true,true,'People']);await js('document.querySelector("main").style.height=""');
 // Archived, Trash and a group are not in the bar, so they have a way back on the page and with the browser's Back.
 for(const place of ['Archived','Trash']){for(const leave of [()=>click('Back to Everyone'),()=>js('history.back()')]){await click(place);await wait('document.querySelector(".list-head h2").textContent==='+JSON.stringify(place));await leave();await wait('document.querySelector(".list-head h2").textContent==="Everyone"');}}
 // Only the list scrolls, also when a favorite far down a long list has a label for screen readers.
 const long=[...'mbqzxcvnlkjhgfdsapoiuytrew'].map(x=>'/fixture/book/long-'+x+'.vcf');for(const h of long)cards.set(h,{raw:'BEGIN:VCARD\r\nVERSION:3.0\r\nUID:'+h.slice(14,-4)+'\r\nFN:'+h.slice(19,20).toUpperCase()+' Long\r\nX-GOREECLOUD-FAVORITE:TRUE\r\nEND:VCARD\r\n',tag:'"long"'});
 const still='(()=>{const l=document.querySelector(".list-scroll");l.scrollTop=1e6;window.scrollTo(0,1e6);const r=[scrollY,document.querySelector("main").scrollTop,l.scrollTop>0,document.documentElement.scrollHeight<=innerHeight];l.scrollTop=0;return r})()';
 await click('Refresh');await wait(has('Z Long'));assert.deepEqual(await js(still),[0,0,true,true]);
 await cdp('Emulation.setDeviceMetricsOverride',WIDE);assert.deepEqual(await js(still),[0,0,true,true]);await view('Z Long');await wait('!!document.querySelector(".person")');assert.deepEqual(await js(still),[0,0,true,true]);await click('Edit');await wait('!!document.querySelector("form.editor")');assert.deepEqual(await js(still),[0,0,true,true]);await click('Cancel');
 // On Groups the round button makes a group, and people to choose from are in order of name, not of file.
 await cdp('Emulation.setDeviceMetricsOverride',NARROW);if(await js('document.querySelector(".person")?.checkVisibility()??false'))await click('Back to list');await js('[...document.querySelectorAll(".bar button")].find(b=>b.textContent==="Groups").click()');await wait('document.querySelector(".list-head h2").textContent==="Groups"');
 await js('document.querySelector(".list-head>.primary").click()');await wait(has('Create group'));assert.deepEqual(await js('(()=>{const n=[...document.querySelectorAll(".pick li label>span:last-child")].map(l=>l.textContent.replace(/ \\((archived|in Trash)\\)$/,""));return [n.length>26,JSON.stringify(n)===JSON.stringify([...n].sort((a,b)=>a.localeCompare(b,undefined,{sensitivity:"base",numeric:true})))]})()'),[true,true]);await click('Cancel');await js('[...document.querySelectorAll(".bar button")].find(b=>b.textContent==="People").click()');
 await cdp('Emulation.setDeviceMetricsOverride',NARROW);if(await js('document.querySelector(".person")?.checkVisibility()??false'))await click('Back to list');for(const h of long)cards.delete(h);await click('Refresh');await wait('!document.body.innerText.includes("Z Long")');
 // Save stays in reach at the end of a long form, and every task screen fits every width.
 await view('New Batch');await click('Edit');await wait('!!document.querySelector("form.editor")');await js('document.querySelector(".pane").scrollTop=1e6');
 assert.ok(await js('(()=>{const b=[...document.querySelectorAll(".task-bar button")].find(b=>b.textContent==="Save").getBoundingClientRect();return b.top>=0&&b.bottom<=120&&document.elementFromPoint(b.x+b.width/2,b.y+b.height/2).textContent==="Save"})()'));
 const fits=async name=>{for(const width of [320,390,720,900,1280]){await cdp('Emulation.setDeviceMetricsOverride',{...WIDE,width});assert.deepEqual(await js('[document.documentElement,...document.querySelectorAll(".pane,.settings-panel,.signed-out")].filter(e=>e.checkVisibility()&&e.scrollWidth>e.clientWidth).map(e=>e.className||e.tagName)'),[],name+' at '+width);
  assert.deepEqual(await js('[...document.querySelectorAll("button,select,input:not([type=checkbox]):not([type=file]),label.check,label.prefer,label.file-button")].filter(e=>e.checkVisibility()).map(e=>[(e.getAttribute("aria-label")||e.textContent).slice(0,30),Math.round(e.getBoundingClientRect().height)]).filter(([,h])=>h&&h<44)'),[],'small targets in '+name+' at '+width);}await cdp('Emulation.setDeviceMetricsOverride',WIDE);};
 await fits('editor');await click('Cancel');await edit('New Batch');
 assert.equal(await js('[...document.querySelectorAll("label")].find(l=>l.textContent==="Birthday").querySelector("input").type'),'date');await click('Cancel');
 await view('New Batch');await click('Move to Trash');await wait('!document.querySelector(".person")&&!document.querySelector("[role=status]")');await click('Trash');await view('New Batch');await wait(has('In Trash'));
 assert.equal(await js('document.querySelectorAll(".editor a").length'),0);assert.ok(await js(has('+1 (205) 555-0142')));await fits('Trash');await click('Restore from Trash');await wait('!document.querySelector(".editor")&&!document.querySelector("[role=status]")');
 await click('Settings');await fits('settings');assert.deepEqual(await js('[...document.querySelectorAll(".links a")].map(a=>[a.target,a.rel]).filter(([t,r])=>t!=="_blank"||r!=="noopener noreferrer")'),[]);await click('Done');
 await click('Manage contacts');await fits('managing');await click('Cancel management');
 // Another app's file name, with a space, "@" and an accent and no ending, opens, saves and deletes like any other.
 const odd='/fixture/book/Zo%C3%AB%20Odd%40home';cards.set(odd,{raw:'BEGIN:VCARD\r\nVERSION:3.0\r\nUID:odd-name\r\nFN:Zoë Odd\r\nEND:VCARD\r\n',tag:'"odd"'});
 await click('Everyone');await click('Refresh');await view('Zoë Odd');await click('Add to favorites');await wait('!!document.querySelector("[aria-label=\'Remove from favorites\']")&&!document.querySelector("[role=status]")');assert.match(cards.get(odd).raw,/X-GOREECLOUD-FAVORITE:TRUE/);
 await click('Move to Trash');await wait('!document.querySelector(".person")&&!document.querySelector("[role=status]")');await click('Trash');await view('Zoë Odd');await answers(true);await click('Delete permanently');await wait('!document.querySelector(".editor")&&!document.querySelector("[role=status]")');assert.ok(!cards.has(odd));await click('Everyone');
 // Control the clock and scheduled tick only in the synthetic test document.
 await cdp('Page.bringToFront');
 await js('(()=>{window.fixtureTimers=new Map();window.fixtureNow=Date.now;window.fixtureSetInterval=window.setInterval;window.fixtureClearInterval=window.clearInterval;window.setInterval=(fn,ms,...args)=>{if(ms!==5000)return window.fixtureSetInterval(fn,ms,...args);const id=window.fixtureSetInterval(()=>{},2147483647);window.fixtureTimers.set(id,fn);return id};window.clearInterval=id=>{window.fixtureTimers.delete(id);return window.fixtureClearInterval(id)};return true})()');
 await click('Settings');await wait(has('Keep the list up to date'));
 assert.equal(await js('[...document.querySelectorAll("label")].find(l=>l.textContent.trim()==="Keep the list up to date").querySelector("input").checked'),false);
 await toggle('Keep the list up to date');await click('Done');
 await wait('window.fixtureTimers.size===1');
 const tick=()=>js('(()=>{document.activeElement?.blur();[...window.fixtureTimers.values()].forEach(f=>f());return true})()');
 const baseline=reports;
 await tick();await pause(100);assert.equal(reports,baseline);
 await js('Date.now=()=>window.fixtureNow()+120000');await tick();await wait('!document.querySelector("[role=status]")');
 for(let i=0;i<100&&reports===baseline;i++)await pause(20);
 assert.equal(reports,baseline+1);await wait('window.fixtureTimers.size===1');
 await click('New contact');await wait('window.fixtureTimers.size===0');await input('Name','Unsaved synthetic draft');
 const duringEdit=reports;await js('Date.now=()=>window.fixtureNow()+240000');await tick();await pause(100);assert.equal(reports,duringEdit);assert.ok(await js(has('Create contact')));
 await click('Cancel');await wait('window.fixtureTimers.size===1');
 // Hidden documents must not initiate a read even when it is due.
 await js('Object.defineProperty(document,"visibilityState",{configurable:true,value:"hidden"})');await tick();await pause(100);assert.equal(reports,duringEdit);
 await js('delete document.visibilityState');
 failReport=true;await tick();await wait(has("Couldn't update"));await wait('window.fixtureTimers.size===0');assert.equal(reports,duringEdit+1);
 await tick();await pause(100);assert.equal(reports,duringEdit+1);
 failReport=false;await click('Refresh');await wait(has('Last updated:'));await wait('window.fixtureTimers.size===1');
 await click('Settings');await toggle('Keep the list up to date');await click('Done');await wait('window.fixtureTimers.size===0');
 await js('(()=>{Date.now=window.fixtureNow;window.setInterval=window.fixtureSetInterval;window.clearInterval=window.fixtureClearInterval;return true})()');
 await click('Sign out');await wait(has('Connect to your address books'));assert.equal(await js('localStorage.length+sessionStorage.length'),0);assert.equal(await js('document.documentElement.dataset.gcTheme'),'auto');
 console.log('PASS Chromium: unsaved-draft guard, browser Back closes one screen at a time, task screens at five widths with 44px targets, read-only Trash, floating navigation, lettered list, read-only person and group view, safe links, one-tap favorite/archive with revision guard, menus and arrow keys, phone pages, branded header/favicon, 360px/1280px responsive layout, login, contact create/edit, group membership/filter, export cancellation and fresh complete vCard download, stale Trash rejection, recoverable Trash, restore, canceled and confirmed permanent delete, single-card import/cancel/duplicate UID, accent/phone search, private-note exclusion, duplicate review, profile fields, favorite/archive/restore, structured names and preferred/labeled phone/email edits, address and relationship add/edit/remove, photo picker/preview/cancel/save/avatar/remove, settings/theme/photo/detail preferences, selected-field sharing, bulk import/cancel/skip/partial failure, contact copy and non-destructive combine, failed read/retry, cross-book copy, section jump, compact directory, bulk management cancellation/stale/partial/success/archive/restoration, edit conflict recovery, bulk group membership, opt-in refresh interval/edit/hidden/error guards, sign-out and empty storage.');
}finally{
 if(socket)socket.close();if(child&&child.exitCode===null){child.kill();await new Promise(r=>child.once('exit',r));}
 await new Promise(r=>server.close(r));await fs.rm(dir,{recursive:true,force:true,maxRetries:12,retryDelay:200});
}
