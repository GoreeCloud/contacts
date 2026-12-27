// Radicale and GoreeCloud DAV at the same time, in a real Chromium, against two pretend servers with invented people.
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {drive,pause} from './chromium.mjs';
import {start,PLACES,LINK} from './two-places-fixture.mjs';
const dir=await fs.mkdtemp(path.join(os.tmpdir(),'gc-contacts-two-')),fixture=await start(),{state}=fixture;
let stop=async()=>{};
try{
 const driver=await drive(dir),{cdp,js,wait,act,click,input,view,edit,answers,has}=driver;stop=driver.stop;
 const size=(width,height=900)=>cdp('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
 const idle='!document.querySelector(".signed-in>[role=status]")',settled=()=>wait(idle);
 // What one server holds: by name, unfolded, without the ones in Trash unless asked.
 const lines=raw=>raw.replace(/\r\n[ \t]/g,'').split('\r\n'),named=(place,name)=>[...state[place].cards.values()].filter(c=>lines(c.raw).includes('FN:'+name)).map(c=>lines(c.raw));
 const only=(place,name)=>{const found=named(place,name);assert.equal(found.length,1,name+' in '+place);return found[0];},linkOf=l=>l.find(x=>x.startsWith(LINK)),trashed=l=>l.includes('X-GOREECLOUD-TRASHED:TRUE');
 const copy=place=>JSON.stringify([...state[place].cards].map(([h,c])=>[h,c.raw,c.tag]));
 const rows='[...document.querySelectorAll(".entry")].map(e=>[e.querySelector("strong").textContent,[...e.querySelectorAll(".mark")].map(m=>m.className.replace(/.*mark-/,"")).join("+")])',list=()=>js(rows);
 const signIn=async(name,password)=>{await js('(()=>{const s=document.querySelector("section[aria-label='+name+']");const set=(f,v)=>{Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,"value").set.call(f,v);f.dispatchEvent(new Event("input",{bubbles:true}))};set(s.querySelector("[name=username]"),"owen");set(s.querySelector("[name=password]"),'+JSON.stringify(password)+');return true})()');await click('Sign in to '+name);};
 const choose=(name,label)=>js('(()=>{const e=[...document.querySelectorAll("label")].find(l=>l.querySelector("input[type=radio]")&&l.textContent.includes('+JSON.stringify(label)+')&&(!'+JSON.stringify(name)+'||l.closest("fieldset").textContent.startsWith('+JSON.stringify(name)+')));if(!e)throw Error("No choice '+label+'");e.querySelector("input").click();return true})()');
 const settings=async page=>{await click('Settings');await click(page);};
 await size(1440);await cdp('Page.enable');await cdp('Page.navigate',{url:fixture.origin});await wait(has('Open your address book.'));

 // Signing in: both servers are offered by name, a password goes to its own server only, and one is enough.
 assert.deepEqual(await js('[...document.querySelectorAll(".doors section")].map(s=>[s.getAttribute("aria-label"),s.querySelector(".mark").getAttribute("src"),s.querySelector("p").textContent])'),[['DAV','/assets/mark-dav.svg','dav.example.com'],['Radicale','/assets/mark-radicale.svg','radicale.example.com']]);
 assert.ok(await js('[...document.querySelectorAll(".mark")].every(m=>m.complete&&m.naturalWidth>0)'));
 await signIn('DAV','wrong');await wait(has('Check your username and password')+'||!!document.querySelector("[role=alert]")');assert.ok(state.requests.length&&state.requests.every(([place])=>place==='dav'));assert.equal(await js('document.querySelector("section[aria-label=DAV] [name=password]").value'),'');
 await signIn('DAV',PLACES.dav.password);await wait('document.querySelectorAll(".entry").length>0');await settled();
 assert.equal(await js('document.querySelectorAll(".entry .mark,.from,.home").length'),0,'one server needs no marks');assert.ok(!await js(has('Kept in')));
 assert.ok(state.requests.every(([place])=>place==='dav'));
 await settings('Where contacts are kept');await signIn('Radicale',PLACES.radicale.password);await wait(has('New contacts go to'));await settled();
 for(const [place,,,auth] of state.requests)assert.notEqual(auth,'owen:'+PLACES[place==='dav'?'radicale':'dav'].password,'a password went to the other server');
 assert.ok(await js('[...document.querySelectorAll(".server li")].some(l=>l.textContent.includes("Swim club")&&l.textContent.includes("read only"))'));

 // One list. Each person once, with a mark for every place. The mark is also said aloud.
 await click('Everyone');const all=await list();assert.equal(all.length,17);
 assert.deepEqual(all.filter(([n])=>['Ben Okafor','Hugo Lind','Dana Whit','Nora Field'].includes(n)),[['Ben Okafor','radicale'],['Dana Whit','dav+radicale'],['Hugo Lind','dav'],['Nora Field','dav+radicale']]);
 assert.match(await js('[...document.querySelectorAll(".entry")].find(e=>e.textContent.includes("Nora Field")).innerHTML'),/In DAV and Radicale|alt="(In )?DAV"/);
 for(const [name,count,test] of [['DAV',10,m=>m.includes('dav')],['Radicale',10,m=>m.includes('radicale')],['In both',3,m=>m==='dav+radicale'],['All',17,()=>true]]){await js('[...document.querySelectorAll(".from button")].find(b=>b.textContent==='+JSON.stringify(name)+').click()');await wait('document.querySelectorAll(".entry").length==='+count);assert.ok((await list()).every(([,m])=>test(m)),name);}
 // Another number format in the other card is found, and a search looks in both cards of a linked person.
 await input('Search contacts','5550157');await wait('document.querySelectorAll(".entry").length===1');assert.deepEqual(await list(),[['Nora Field','dav+radicale']]);await input('Search contacts','');
 // An address book can be left out of the list, and nothing on the servers changes.
 const before=[copy('dav'),copy('radicale')];await settings('Where contacts are kept');const flip=label=>js('[...document.querySelectorAll(".server label")].find(l=>l.textContent.startsWith('+JSON.stringify(label)+')).querySelector("input").click()');
 await flip('Swim club');await click('Everyone');await wait('document.querySelectorAll(".entry").length===16');await settings('Where contacts are kept');await flip('Swim club');await click('Everyone');await wait('document.querySelectorAll(".entry").length===17');assert.deepEqual([copy('dav'),copy('radicale')],before);

 // A linked person: both places named, what only one has is marked, and comparing changes nothing until it is saved.
 await view('Nora Field');await wait(has('Compare 3 differences'));assert.ok(await js(has('Work, only in Radicale'))&&await js(has('Birthday, only in DAV')));
 await click('Compare 3 differences');await wait(has('Nothing changes until you save.'));assert.ok(await js(has('March 8, 1980')));assert.ok(await js('[...document.querySelectorAll("button")].find(b=>b.textContent==="Save in both").disabled'));
 await click('Copy to Radicale');await choose('','Teacher');await js('[...document.querySelectorAll(".pick-one")].find(l=>l.textContent==="Music teacher").querySelector("input").click()');assert.deepEqual([copy('dav'),copy('radicale')],before);
 await click('Save in both');await wait(has('Saved in both.'));assert.ok(only('radicale','Nora Field').includes('BDAY:1980-03-08')&&only('radicale','Nora Field').includes('TITLE:Music teacher'));assert.equal(copy('dav'),before[0],'DAV had both already');
 assert.ok(only('radicale','Nora Field').includes('TEL;TYPE=CELL,PREF:312-555-0142'),'a number in its own form stays as it is');assert.ok(await js(has('Compare 1 difference')));
 // An edit reaches both cards and leaves the difference alone.
 await edit('Nora Field');await wait(has('A change is saved in both places.'));await input('Nickname','Nono');await click('Save');await wait('!document.querySelector(".editor")');await settled();
 assert.ok(only('dav','Nora Field').includes('NICKNAME:Nono')&&only('radicale','Nora Field').includes('NICKNAME:Nono'));assert.ok(!only('dav','Nora Field').some(l=>l.includes('0157'))&&only('radicale','Nora Field').some(l=>l.includes('0157')));
 // Saved in one place only: said by name, nothing repeated, and it shows as a difference.
 state.radicale.fail=m=>m==='PUT';await edit('Nora Field');await input('Nickname','Half');await click('Save');await wait(has('Saved in DAV only. Radicale:'));state.radicale.fail=null;
 assert.ok(only('dav','Nora Field').includes('NICKNAME:Half')&&only('radicale','Nora Field').includes('NICKNAME:Nono'));await wait(has('Compare 2 differences'));

 // New: the place is named before saving. Radicale first; the choice is DAV or both as well.
 const make=async(name,place)=>{await click('New contact');await wait('!!document.querySelector("form.editor")');assert.ok(await js('[...document.querySelectorAll("form.editor .choices label")].find(l=>l.textContent.includes("Radicale")).querySelector("input").checked'));if(place)await js('[...document.querySelectorAll("form.editor .choices label")].find(l=>l.textContent.startsWith('+JSON.stringify(place)+')).querySelector("input").click()');await input('Name',name);await click('Save');await wait('!document.querySelector(".editor")&&document.querySelector("#person-name")?.textContent==='+JSON.stringify(name));await settled();};
 await make('Rita Radic');only('radicale','Rita Radic');assert.equal(named('dav','Rita Radic').length,0);
 await make('Dora Dav','DAV');only('dav','Dora Dav');assert.equal(named('radicale','Dora Dav').length,0);
 await make('Bo Both','Both');assert.ok(linkOf(only('dav','Bo Both')));assert.equal(linkOf(only('dav','Bo Both')),linkOf(only('radicale','Bo Both')));assert.deepEqual((await list()).filter(([n])=>n==='Bo Both'),[['Bo Both','dav+radicale']]);
 state.dav.fail=m=>m==='PUT';await make('Una Only','Both');assert.ok(await js(has('Saved in Radicale only. DAV:')));only('radicale','Una Only');assert.equal(named('dav','Una Only').length,0);state.dav.fail=null;

 // Same person twice: a suggestion, never done alone. Linking adds one private line, keeping apart remembers the no, and undoing takes the line away.
 await settings('Same person twice');await wait(has('3 pairs look alike.'));const elise=only('dav','Elise Hart');
 await click('Link Elise Hart in DAV and E. Hart in Radicale');await wait(has('2 pairs look alike.'));await settled();assert.deepEqual(only('dav','Elise Hart').filter(l=>!l.startsWith(LINK)),elise);assert.equal(linkOf(only('dav','Elise Hart')),linkOf(only('radicale','E. Hart')));
 await click('Keep Mia Rowe and Mia Rowe apart');await wait(has('1 pair looks alike.'));await settled();
 await click('Everyone');assert.equal((await list()).filter(([n])=>n==='Mia Rowe').length,2);await answers(true);await view('Elise Hart');await click('Show as two people');await wait('['+rows+'][0].some(([n])=>n==="E. Hart")');await settled();assert.deepEqual(only('dav','Elise Hart'),elise);assert.equal(linkOf(only('radicale','E. Hart')),undefined);

 // Copy links the two. Move saves there, checks there, and only then uses Trash here. If the other place loses it, nothing leaves.
 await view('Ben Okafor');const ben=only('radicale','Ben Okafor');await click('Copy to DAV');await wait('!!document.querySelector("dialog.move[open]")');await click('Copy instead');await wait(has('1 person copied to DAV.'));
 assert.equal(linkOf(only('dav','Ben Okafor')),linkOf(only('radicale','Ben Okafor')));assert.deepEqual(only('radicale','Ben Okafor').filter(l=>!l.startsWith(LINK)),ben);
 await view('Finn Archer');await click('Copy to DAV');await wait('!!document.querySelector("dialog.move[open]")');await click('Move');await wait(has('1 person moved to DAV.'));only('dav','Finn Archer');assert.ok(!trashed(only('dav','Finn Archer'))&&trashed(only('radicale','Finn Archer')));assert.deepEqual((await list()).filter(([n])=>n==='Finn Archer'),[['Finn Archer','dav']]);
 const real=state.put;state.put=(place,href,raw)=>real(place,href,place==='dav'&&raw.includes('FN:Iris Vance')?raw.replace(/EMAIL.*\r\n/,''):raw);
 await view('Iris Vance');await click('Copy to DAV');await wait('!!document.querySelector("dialog.move[open]")');await click('Move');await wait(has('could not be confirmed in DAV, so nothing was changed in Radicale'));assert.ok(!trashed(only('radicale','Iris Vance')));state.put=real;
 // Choosing several, on both sides. A group stays in the address book it was made in.
 await click('Choose several');await view('Omar Reyes');await view('Rita Radic');await wait(has('2 chosen'));await click('Copy or move the chosen');await wait(has('Move 2 people to DAV?'));await click('Move');await wait(has('2 people moved to DAV.'));for(const n of ['Omar Reyes','Rita Radic'])assert.ok(!trashed(only('dav',n))&&trashed(only('radicale',n)));
 await click('New group');await wait('!!document.querySelector("form.editor")');await js('[...document.querySelectorAll("form.editor .choices label")].find(l=>l.textContent.startsWith("DAV")).querySelector("input").click()');
 const offered=await js('[...document.querySelectorAll(".pick li label>span:last-child")].map(l=>l.textContent)');assert.ok(offered.some(n=>n.startsWith('Hugo Lind'))&&!offered.some(n=>n.startsWith('Theodore Banks')),'only people of the same address book');await click('Cancel');

 // Read only: a book somebody shared can be seen and not changed.
 await click('Everyone');await view('Vera Coach');await wait(has('This address book is read only for you.'));assert.ok(await js('["Edit","Add to favorites"].every(l=>document.querySelector("[aria-label=\'"+l+"\']").disabled)'));

 // A silent server: its people stay, dimmed and unchangeable; the other place goes on working; nothing is retried by itself.
 const count=await js('document.querySelectorAll(".entry").length');state.radicale.down=true;await click('Refresh');await wait(has('Radicale is not answering'));await settled();assert.equal(await js('document.querySelectorAll(".entry").length'),count);
 await view('Theodore Banks');await wait(has('Radicale is not answering. You can change this again when it does.'));assert.ok(await js('document.querySelector("[aria-label=Edit]").disabled'));
 await view('Hugo Lind');await click('Add to favorites');await settled();assert.ok(only('dav','Hugo Lind').includes('X-GOREECLOUD-FAVORITE:TRUE'));
 await click('New contact');await wait('!!document.querySelector("form.editor")');assert.ok(!await js('[...document.querySelectorAll("form.editor .choices label")].some(l=>l.textContent.includes("Radicale")&&!l.querySelector("input").disabled)'));await click('Cancel');
 const asked=state.requests.length;await pause(400);assert.equal(state.requests.length,asked);state.radicale.down=false;await click('Try Radicale again');await wait('!('+has('is not answering')+')');await settled();

 // The phone: one sheet instead of tabs, the browser's Back closes it, and every page fits.
 await size(390,844);await wait('document.querySelector(".show-button")?.checkVisibility()||document.querySelector(".person")?.checkVisibility()');if(await js('!!document.querySelector(".person")'))await click('Back to list');
 await js('document.querySelector(".show-button").click()');await wait('!!document.querySelector("dialog[open]")');await js('history.back()');await wait('!document.querySelector("dialog[open]")');assert.ok(await js('document.querySelector(".list-pane").checkVisibility()'));
 await js('document.querySelector(".show-button").click()');await wait('!!document.querySelector("dialog[open]")');await choose('','In both');await wait('!document.querySelector("dialog[open]")||document.querySelector(".show-button").textContent==="In both"');if(await js('!!document.querySelector("dialog[open]")'))await js('history.back()');await wait('!document.querySelector("dialog[open]")');assert.ok((await list()).every(([,m])=>m==='dav+radicale'));
 const fits=async name=>{for(const width of [320,390,719,720,900,1119,1120,1440]){await size(width);await pause(60);assert.deepEqual(await js('[document.documentElement,...document.querySelectorAll(".rail nav,.list-head,.search-row,.list-scroll,.pane,.bar,.settings-panel,.settings-nav,dialog[open]")].filter(e=>e.checkVisibility()&&e.scrollWidth>e.clientWidth).map(e=>e.className||e.tagName)'),[],name+' at '+width);
  assert.deepEqual(await js('[...document.querySelectorAll("button,select,input:not([type=checkbox]):not([type=radio]):not([type=file]),label.check,.choices label,.pick-one")].filter(e=>e.checkVisibility()).map(e=>[(e.getAttribute("aria-label")||e.textContent).slice(0,30),Math.round(e.getBoundingClientRect().height)]).filter(([,h])=>h&&h<44)'),[],'small targets in '+name+' at '+width);}};
 await fits('list');await view('Nora Field');await fits('linked person');await js('[...document.querySelectorAll("button")].find(b=>b.getAttribute("aria-label")?.startsWith("Compare")).click()');await wait(has('Nothing changes until you save.'));await fits('compare');await click('Leave as they are');
 await click('Edit');await wait('!!document.querySelector("form.editor")');await fits('editor');await click('Cancel');await size(1440);await click('New contact');await wait('!!document.querySelector("form.editor")');await fits('new contact');await click('Cancel');
 for(const page of ['Where contacts are kept','Same person twice'])
  {await size(1440);await settings(page);await fits(page);}

 // Signing out of one place keeps the other; signing out of everything leaves nothing in the browser.
 await size(1440);await settings('Where contacts are kept');await click('Sign out of DAV');await wait('!!document.querySelector("section[aria-label=DAV] form")');await click('Everyone');assert.equal(await js('document.querySelectorAll(".entry .mark").length'),0);assert.ok((await list()).some(([n])=>n==='Theodore Banks')&&!(await list()).some(([n])=>n==='Hugo Lind'));
 await click('Settings');await click('Sign out');await wait(has('Open your address book.'));assert.equal(await js('localStorage.length+sessionStorage.length'),0);assert.ok(await js('[...document.querySelectorAll("input")].every(i=>!i.value)'));
 console.log('PASS Chromium, two places: own password for each server, one list with marks, filters, search in both, hidden book, compare and save, edit carried over, partial failure named, new in Radicale/DAV/both, link/keep apart/undo, copy, move checked before Trash, choose several, group inside one book, read-only book, silent server, phone sheet and Back, eight widths with 44px targets, sign out of one and of all.');
}finally{await stop();await fixture.stop();await fs.rm(dir,{recursive:true,force:true,maxRetries:12,retryDelay:200});}
