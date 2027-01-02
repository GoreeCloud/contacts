// Two invented devices that work offline and then sync through the gateway with the real GoreeCloud DAV. Started by dav_check.py.
// It uses the web app's own store, merge, sync and DAV client. Only the browser's XML reader is replaced by a small one.
import assert from 'node:assert/strict';
import {Ledger,MemoryVault,HERE} from '../web/src/ledger.js';
import {sync} from '../web/src/sync.js';
import {Dav,SignedOut} from '../web/src/dav.js';
import {makeCard,values,unfold} from '../web/src/cards.js';
import {same} from '../web/src/merge.js';
const {base,origin,password}=JSON.parse(await new Promise(r=>{let s='';process.stdin.on('data',c=>s+=c).on('end',()=>r(s));}));
const words={lt:'<',gt:'>',amp:'&',quot:'"',apos:"'"},plain=s=>s.replace(/&(?:#x([0-9a-f]+)|#(\d+)|(\w+));/gi,(m,h,d,w)=>w?words[w]??m:String.fromCodePoint(h?parseInt(h,16):Number(d)));
globalThis.DOMParser=class{parseFromString(raw){
 const top={children:[],ns:{}};let at=top;const stack=[];
 for(const [,end,name,attrs,closed,data,text] of raw.replace(/^\s*<\?[^>]*\?>/,'').matchAll(/<(\/?)([\w:.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>|<!\[CDATA\[([\s\S]*?)\]\]>|([^<]+)/g)){
  if(text!==undefined||data!==undefined){const t=data??plain(text);for(const e of [at,...stack])e.textContent=(e.textContent||'')+t;continue;}
  if(end){at=stack.pop();continue;}
  const ns={...at.ns};for(const [,p,v] of attrs.matchAll(/\sxmlns(?::([\w.-]+))?\s*=\s*["']([^"']*)["']/g))ns[p||'']=plain(v);
  const [a,b]=name.includes(':')?name.split(':'):['',name],e={children:[],ns,namespaceURI:ns[a]??null,localName:b,textContent:''};at.children.push(e);if(!closed){stack.push(at);at=e;}
 }
 return {documentElement:top.children[0],querySelector:()=>null};
}};
const way=globalThis.fetch;let online=true;
globalThis.fetch=(path,how)=>online?way(base+path,how):Promise.reject(TypeError('offline'));
const HOME='/owen/home/',client=()=>new Dav(origin,'owen',password),device=async()=>{const l=await Ledger.open(new MemoryVault());await l.note({account:{kind:'dav',id:crypto.randomUUID()}});return l;};
const find=(l,n)=>l.cards().find(c=>c.name===n),edit=(l,n,change)=>{const c=find(l,n);return l.save(HOME,makeCard({...c,...change},c),c);},fresh=(name,...l)=>['BEGIN:VCARD','VERSION:3.0','UID:dev-'+name.toLowerCase().replace(/\W/g,'-'),'FN:'+name,'N:'+name+';;;;',...l,'END:VCARD',''].join('\r\n');

await assert.rejects(sync(await device(),new Dav(origin,'owen','wrong')),SignedOut);
const a=await device(),b=await device();await sync(a,client());await sync(b,client());const before=a.cards().length;assert.equal(b.cards().length,before);
assert.deepEqual(a.books.map(x=>[x.name,x.writable]),[['Home',true],['School',false],['Swim club',false]]);
// Offline on both, with the same person changed on both.
await a.save(HOME,fresh('Ada Both','TEL;TYPE=CELL:1','X-OTHER-APP;TYPE=a:keep\\, this'),null);await a.save(HOME,fresh('Ada Gone'),null);await sync(a,client());await sync(b,client());
online=false;await edit(a,'Ada Both',{nickname:'One'});await edit(b,'Ada Both',{title:'Two'});await b.remove(find(b,'Ada Gone'));await a.save(HOME,fresh('Ada New'),null);await assert.rejects(sync(a,client()),e=>e.lost===true);online=true;
for(const l of [a,b,a])await sync(l,client());
for(const l of [a,b]){const c=find(l,'Ada Both');assert.deepEqual([c.nickname,c.title],['One','Two']);assert.ok(unfold(c.raw).includes('X-OTHER-APP;TYPE=a:keep\\, this'));assert.ok(!find(l,'Ada Gone')&&find(l,'Ada New'));assert.equal(l.waiting().length,0);}
// The same detail on both: a question, and after the answer the same everywhere.
await edit(a,'Ada Both',{title:'Coach'});await edit(b,'Ada Both',{title:'Head coach'});await sync(a,client());await sync(b,client());const twice=find(b,'Ada Both');assert.ok(twice.clash);assert.deepEqual(b.choices(twice.href).open.map(o=>[o.mine,o.theirs]),[['Head coach','Coach']]);
await b.choose(twice.href,{TITLE:'mine'});await sync(b,client());await sync(a,client());assert.equal(find(a,'Ada Both').title,'Head coach');
// Somebody who was kept without an account, and is in DAV already under the same identifier.
const c=await Ledger.open(new MemoryVault());await c.note({account:{kind:'here',id:'x'},books:[{href:HERE,name:'On this device',writable:true}]});await c.save(HERE,fresh('Ada New','NOTE:from here'),null);await c.save(HERE,fresh('Ada Late'),null);await c.note({account:{kind:'dav',id:'x'}});await sync(c,client());assert.equal(find(c,'Ada New').note,'from here');assert.ok(find(c,'Ada Late').href.startsWith(HOME));
// What DAV refuses stays here, is named, and holds nobody up.
await c.save(HOME,fresh('Ada Large','NOTE:'+'x'.repeat(1100*1024)),null);await c.save(HOME,fresh('Ada Small'),null);await sync(c,client());assert.ok(find(c,'Ada Large').refused);assert.equal(find(c,'Ada Large').waiting,true);await sync(a,client());assert.ok(find(a,'Ada Small')&&!find(a,'Ada Large'));await c.remove(find(c,'Ada Large'));
for(const n of ['Ada Both','Ada New','Ada Late','Ada Small'])await c.remove(find(c,n));await sync(c,client());await sync(a,client());await sync(b,client());
for(const l of [a,b,c]){assert.equal(l.cards().length,before);assert.equal(l.waiting().length,0);}for(const x of a.cards())assert.ok(same(x.raw,b.map.get(x.href).raw));
assert.equal(new Set(a.cards().map(x=>values(x.raw,'UID')[0]+x.href)).size,before);
