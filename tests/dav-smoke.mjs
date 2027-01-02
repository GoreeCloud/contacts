// Contacts with GoreeCloud DAV as its only server, in a real Chromium, against a pretend DAV with invented people.
// browser-smoke.mjs checks everything that works the same with one address book. This is about three: two that can be changed and a shared one that can't.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {drive,pause} from './chromium.mjs';
import {start,DAV} from './dav-fixture.mjs';
const dir=await fs.mkdtemp(path.join(os.tmpdir(),'gc-contacts-dav-')),fixture=await start(),{state}=fixture;
let stop=async()=>{};
try{
 const driver=await drive(dir),{cdp,js,wait,click,input,view,edit,has}=driver;stop=driver.stop;
 const size=(width,height=900)=>cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
 const settled=()=>wait('!document.querySelector(".signed-in>[role=status]")&&document.querySelector(".strip.still")?.textContent.includes("Everything is the same in DAV")'),settings=async page=>{await click('Settings');await click(page);};
 const lines=raw=>raw.replace(/\r\n[ \t]/g,'').split('\r\n'),named=name=>[...state.cards].filter(([,c])=>lines(c.raw).includes('FN:'+name)),only=name=>{const f=named(name);assert.equal(f.length,1,name);return lines(f[0][1].raw);};
 const names=()=>js('[...document.querySelectorAll(".entry strong")].map(e=>e.textContent)'),copy=()=>JSON.stringify([...state.cards].map(([h,c])=>[h,c.raw,c.tag]));
 const signIn=async password=>{await js('(()=>{const s=document.querySelector(".doors");const set=(f,v)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(f,v);f.dispatchEvent(new Event("input",{bubbles:true}))};set(s.querySelector("[name=username]"),"owen");set(s.querySelector("[name=password]"),'+JSON.stringify(password)+');return true})()');await click('Sign in');};
 await size(1440);await cdp('Page.enable');await cdp('Page.navigate',{url:fixture.origin});await wait(has('Or start right here'));await click('Sign in');

 // One way in. The page names the DAV it belongs to, asks for a device password, and says nothing about another server.
 await wait(has('dav.example.com'));assert.equal(await js('document.querySelectorAll("form").length'),1);assert.ok(await js(has('Device password'))&&!await js('/radicale/i.test(document.body.textContent)'));
 await signIn('wrong');await wait('!!document.querySelector("[role=alert]")');assert.equal(await js('document.querySelector("[name=password]").value'),'');
 await signIn(DAV.password);await wait('document.querySelectorAll(".entry").length>0');await settled();
 const all=await names();assert.equal(all.length,15);assert.ok(all.includes('Tess Young')&&all.includes('Vera Coach')&&!all.includes('Family'));
 assert.ok(!await js('/radicale|both places|in both/i.test(document.body.innerText)'));

 // An address book can be left out of the list, and nothing in DAV changes.
 const before=copy();await settings('Sync');assert.ok(await js('[...document.querySelectorAll(".server li")].some(l=>l.textContent.includes("Swim club")&&l.textContent.includes("read only"))'));assert.ok(await js('(()=>{const m=document.querySelector(".rows .mark");return m.complete&&m.naturalWidth>0})()'));
 const flip=label=>js('[...document.querySelectorAll(".server label")].find(l=>l.textContent.startsWith('+JSON.stringify(label)+')).querySelector("input").click()');
 await flip('Swim club');await click('Everyone');await wait('document.querySelectorAll(".entry").length===14');await settings('Sync');await flip('Swim club');await click('Everyone');await wait('document.querySelectorAll(".entry").length===15');assert.equal(copy(),before);

 // New: with two address books to choose from, the form says where the contact goes. A shared one that can't be changed is not offered.
 const make=async(name,book)=>{await click('New contact');await wait('!!document.querySelector("form.editor .save-in")');assert.deepEqual(await js('[...document.querySelectorAll(".save-in option")].map(o=>o.textContent)'),['Home','School']);if(book)await js('(()=>{const s=document.querySelector(".save-in select");s.value=[...s.options].find(o=>o.textContent==='+JSON.stringify(book)+').value;s.dispatchEvent(new Event("change",{bubbles:true}));return true})()');await input('Name',name);await click('Save');await wait('!document.querySelector(".editor")&&document.querySelector("#person-name")?.textContent==='+JSON.stringify(name));await settled();};
 await make('Hana Home');assert.ok(named('Hana Home')[0][0].startsWith('/owen/home/'));await make('Sol School','School');assert.ok(named('Sol School')[0][0].startsWith('/owen/school/'));
 // A group takes people of its own address book only.
 await click('New group');await wait('!!document.querySelector("form.editor")');const offered=await js('[...document.querySelectorAll(".pick li label>span:last-child")].map(l=>l.textContent)');assert.ok(offered.some(n=>n.startsWith('Hugo Lind'))&&!offered.some(n=>n.startsWith('Tess Young')));await click('Cancel');
 await click('Groups');await view('Family');await wait(has('3 people'));assert.deepEqual(await js('[...document.querySelectorAll(".members strong")].map(e=>e.textContent)'),['Grandma June','Mia Rowe','Nora Field']);
 // A link that the two-server version wrote is kept like every other line that this version does not know.
 await click('Everyone');const old=state.cards.get('/owen/home/leo.vcf');state.put('/owen/home/leo.vcf',old.raw.replace('END:VCARD','X-GOREECLOUD-LINK:0f8fad5b-d9cb-469f-a165-708677289501\r\nEND:VCARD'));await click('Sync now');await settled();
 await edit('Leo Marsh');await input('Nickname','Lee');await click('Save');await wait('!document.querySelector(".editor")');await settled();assert.ok(only('Leo Marsh').includes('NICKNAME:Lee')&&only('Leo Marsh').some(l=>l.startsWith('X-GOREECLOUD-LINK:')));

 // Read only: a book somebody shared can be seen and not changed.
 await view('Vera Coach');await wait(has('This address book is read only for you.'));assert.ok(await js('["Edit","Add to favorites"].every(l=>document.querySelector("[aria-label=\'"+l+"\']").disabled)'));
 // A silent DAV: everybody stays and can be changed. It is tried again after a while, not without a pause.
 const count=(await names()).length;state.down=true;await click('Sync now');await wait(has("DAV isn't answering"));assert.equal((await names()).length,count);const asked=state.requests.length;
 await edit('Theo Banks');await input('Nickname','Ted');await click('Save');await wait(has('Sent to DAV as soon as it answers.'));assert.ok(!only('Theo Banks').includes('NICKNAME:Ted'));await pause(600);assert.ok(state.requests.length-asked<=1);
 state.down=false;await click('Try again now');await settled();assert.ok(only('Theo Banks').includes('NICKNAME:Ted'));

 // Every width: nothing is cut off, and everything can be hit with a finger.
 const fits=async name=>{for(const width of [320,390,719,720,900,1119,1120,1440]){await size(width);await pause(60);assert.deepEqual(await js('[document.documentElement,...document.querySelectorAll(".rail nav,.list-head,.search-row,.list-scroll,.pane,.bar,.settings-panel,.settings-nav,dialog[open]")].filter(e=>e.checkVisibility()&&e.scrollWidth>e.clientWidth).map(e=>e.className||e.tagName)'),[],name+' at '+width);
  assert.deepEqual(await js('[...document.querySelectorAll("button,select,input:not([type=checkbox]):not([type=radio]):not([type=file]),label.check")].filter(e=>e.checkVisibility()).map(e=>[(e.getAttribute("aria-label")||e.textContent).slice(0,30),Math.round(e.getBoundingClientRect().height)]).filter(([,h])=>h&&h<44)'),[],'small targets in '+name+' at '+width);}await size(1440);};
 await fits('person');await click('New contact');await wait('!!document.querySelector("form.editor")');await fits('new contact');await click('Cancel');await settings('Sync');await fits('Sync');await settings('Possible duplicates');await fits('duplicates');

 // Signing out leaves nothing in the browser.
 await settings('Sync');await click('Sign out');await wait(has('Or start right here'));await click('Sign in');assert.equal(await js('localStorage.length+sessionStorage.length'),0);assert.ok(await js('[...document.querySelectorAll("input:not([type=checkbox])")].every(i=>!i.value)'));await fits('signing in');
 console.log('PASS Chromium, GoreeCloud DAV: one sign-in with a device password, three address books in one list, one hidden, saving in a chosen book, groups inside one book, unknown lines kept, a read-only book, a silent DAV, eight widths with 44px targets, sign out.');
}finally{await stop();await fixture.stop();await fs.rm(dir,{recursive:true,force:true,maxRetries:12,retryDelay:200});}
