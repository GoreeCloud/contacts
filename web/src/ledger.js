// The contacts on this device. Every change is written here first and is waiting until DAV has it. No DOM and no network.
// The vault keeps what it is given: in the browser's storage, encrypted, or in memory only.
import {parse,values} from "./cards.js";
import {same,merge,asNew} from "./merge.js";

export const HERE="/this-device/contacts/";
const bookOf=h=>h.slice(0,h.lastIndexOf("/")+1),fresh=(href,raw)=>({href,raw,etag:null,base:null,dirty:"save",at:Date.now(),clash:null,refused:null});
const FRESH={account:null,books:[],last:null,auto:true,told:false,prefs:{}};
// Another tab wrote in between. And: another tab signed out, so what this one was doing has no owner any more.
export class Stale extends Error {constructor(){super("The contacts changed in another tab.");this.name="Stale";}}
export class LeftHere extends Error {constructor(){super("Contacts was signed out in another tab.");this.name="LeftHere";}}
// One record: {href, raw, etag, base, dirty, at, clash, refused, tried}
//  etag   the version at DAV that raw is based on; null while DAV does not have the contact
//  base   what DAV had at that version, while something waits; the middle of a merge
//  dirty  null, "save", "delete", or "sent": DAV took it, and its own version is read next
//  clash  {raw, etag}: DAV has another change of the same detail, and a person has to choose
//  tried  what was last sent, in case the answer got lost
export class Ledger{
 constructor(vault){this.vault=vault;this.queue=Promise.resolve();this.parsed=new Map();this.onChange=null;}
 static async open(vault){const l=new Ledger(vault);await l.reload();return l;}
 async reload(){const {rev,meta,records}=await this.vault.read();this.rev=rev;this.meta={...FRESH,...meta};this.map=new Map(records.map(r=>[r.href,r]));}
 get account(){return this.meta.account;}
 get books(){return this.meta.books;}
 get kept(){return this.vault.kept;}
 // The only way to change something. work looks at what is here now and says what becomes of it: {put, gone, meta, result}.
 // One after the other, written completely or not at all, and only then seen on the screen. When another tab was faster, work looks again.
 turn(work){
  const run=async()=>{for(;;){
   const id=this.account?.id,w=work()||{},put=w.put||[],gone=w.gone||[];
   if(!put.length&&!gone.length&&!w.meta)return w.result;
   const meta=w.meta?{...this.meta,...w.meta}:null;
   try{this.rev=await this.vault.write({rev:this.rev,meta,records:put,gone});}
   catch(e){if(!(e instanceof Stale))throw e;await this.reload();if(this.account?.id!==id){this.onChange?.();throw new LeftHere();}continue;}
   if(meta)this.meta=meta;for(const h of gone)this.map.delete(h);for(const r of put)this.map.set(r.href,r);
   this.onChange?.();return w.result;
  }};
  const done=this.queue.then(run);this.queue=done.catch(()=>{});return done;
 }
 // Another tab wrote something.
 again(){const done=this.queue.then(()=>this.reload());this.queue=done.catch(()=>{});return done.then(()=>this.onChange?.());}
 note(meta){return this.turn(()=>({meta}));}
 waiting(){return [...this.map.values()].filter(r=>r.dirty==="save"||r.dirty==="delete");}
 cards(){
  const writable=new Map(this.books.map(b=>[b.href,b.writable])),out=[],seen=new Map();
  for(const r of this.map.values()){
   if(r.dirty==="delete")continue;
   const known=this.parsed.get(r.href),p=known?.raw===r.raw?known:{raw:r.raw,card:parse(r.raw)};seen.set(r.href,p);
   out.push({...p.card,href:r.href,etag:r.etag??'"here"',waiting:r.dirty==="save",clash:!!r.clash,refused:r.refused||null,at:r.at||null,readOnly:writable.get(bookOf(r.href))===false});
  }
  this.parsed=seen;return out;
 }
 // old is the contact as it was when somebody began to change it. If it changed meanwhile, both changes are put together.
 // Returns what has to be chosen; then nothing was saved.
 // file: a name for the contact's address. The same import on two devices then meets in one place instead of standing there twice.
 change(book,raw,old,take,file){
  if(!old){const uid=values(raw,"UID")[0];if(!uid)throw Error("This contact has no identifier.");
   if([...this.map.values()].some(r=>bookOf(r.href)===book&&r.dirty!=="delete"&&values(r.raw,"UID")[0]===uid))throw Error("This contact is already in the address book.");
   if(file&&this.map.has(book+file))throw Error("This contact is being deleted at the moment. Try again when that is done.");
   return {record:fresh(book+(file||crypto.randomUUID()+".vcf"),raw)};}
  const r=this.map.get(old.href);
  // Deleted elsewhere while it was being changed here: the change wins, and the contact comes back.
  if(!r||r.dirty==="delete")return {record:fresh(book+crypto.randomUUID()+".vcf",raw)};
  let next=raw;
  if(r.raw!==old.raw&&!same(r.raw,old.raw)){const m=merge(old.raw,raw,r.raw,take);if(!m.raw)return m;next=m.raw;}
  return {record:{...r,raw:next,base:r.dirty==="save"?r.base:r.raw,dirty:"save",at:Date.now(),refused:null}};
 }
 save(book,raw,old,take){return this.turn(()=>{const {record,open,also}=this.change(book,raw,old,take);return open?{result:{open,also}}:{put:[record],result:{href:record.href}};});}
 // All of them or none.
 saveAll(changes){return this.turn(()=>({put:changes.map(({book,raw,old,file})=>{const c=this.change(book,raw,old,undefined,file);if(c.open)throw Error("A contact changed meanwhile. Look at it and try again.");return c.record;})}));}
 remove(old){return this.turn(()=>{
  const r=this.map.get(old.href);if(!r)return null;
  return r.etag===null&&!r.tried?{gone:[r.href]}:{put:[{...r,base:r.dirty==="save"?r.base??r.tried:r.raw,dirty:"delete",at:Date.now(),clash:null,refused:null}]};
 });}
 // A person chose between the two versions, or wants to keep both as two people.
 choices(href){const r=this.map.get(href);return r?.clash?merge(r.base,r.raw,r.clash.raw):{open:[],also:[]};}
 choose(href,take){return this.turn(()=>{
  const r=this.map.get(href);if(!r?.clash)return null;
  const m=merge(r.base,r.raw,r.clash.raw,take);if(!m.raw)throw Error("Choose one for every detail.");
  return {put:[{...r,raw:m.raw,base:r.clash.raw,etag:r.clash.etag,dirty:same(m.raw,r.clash.raw)?null:"save",clash:null,at:Date.now()}]};
 });}
 keepBoth(href){return this.turn(()=>{
  const r=this.map.get(href);if(!r?.clash)return null;
  return {put:[{...r,raw:r.clash.raw,etag:r.clash.etag,base:null,dirty:null,clash:null,refused:null},fresh(bookOf(href)+crypto.randomUUID()+".vcf",asNew(r.raw))]};
 });}
 async wipe(){await this.queue;await this.vault.wipe();await this.reload();this.onChange?.();}
}
// Nothing stays on the device. The same as the real one, for a device that is not one's own, and for tests.
export class MemoryVault{
 constructor(){this.kept=false;this.rev=0;this.meta={};this.records=new Map();}
 async read(){return {rev:this.rev,meta:structuredClone(this.meta),records:structuredClone([...this.records.values()])};}
 async write({rev,meta,records=[],gone=[]}){if(rev!==this.rev)throw new Stale();if(meta)this.meta=structuredClone(meta);for(const h of gone)this.records.delete(h);for(const r of records)this.records.set(r.href,structuredClone(r));return ++this.rev;}
 async wipe(){this.rev++;this.meta={};this.records.clear();}
}
