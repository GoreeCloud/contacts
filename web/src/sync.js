// Brings this device and GoreeCloud DAV to the same contacts. Reads first, then puts together, then sends. No DOM.
// A change is only ever sent with the version it is based on, so DAV refuses it when somebody was faster, and nothing is overwritten in silence.
import {same,merge} from "./merge.js";
import {values} from "./cards.js";
import {HERE} from "./ledger.js";
import {RevisionConflict,Refused} from "./dav.js";
const bookOf=h=>h.slice(0,h.lastIndexOf("/")+1);
const ROUNDS=5,MANY_GONE=5;

// What a contact becomes here when DAV says what it has. Returns the new record, or null when it is gone.
export function meet(r,theirs){
 if(!r)return theirs?{href:theirs.href,raw:theirs.raw,etag:theirs.etag,base:null,dirty:null,at:null,clash:null,refused:null}:null;
 if(!theirs){
  if(r.dirty!=="save")return null;
  // Deleted elsewhere, but changed here: the change wins, and DAV gets the contact again.
  return {...r,etag:null,base:null,clash:null,tried:null};
 }
 const plain={...r,raw:theirs.raw,etag:theirs.etag,base:null,dirty:null,at:null,clash:null,refused:null,tried:null};
 if(!r.dirty||r.dirty==="sent")return plain;
 if(r.dirty==="delete"){
  // Changed elsewhere after it was deleted here: nothing is lost, it stays.
  return same(theirs.raw,r.base??"")||r.tried&&same(theirs.raw,r.tried)?{...r,etag:theirs.etag,base:theirs.raw}:plain;
 }
 if(same(theirs.raw,r.raw))return plain;
 // What was sent earlier did arrive, although the answer got lost.
 const base=r.tried&&same(theirs.raw,r.tried)?theirs.raw:r.base;
 if(base&&same(theirs.raw,base))return {...r,etag:theirs.etag,base:theirs.raw,clash:null,tried:null};
 const m=merge(base??"",r.raw,theirs.raw);
 if(!m.raw)return {...r,clash:{raw:theirs.raw,etag:theirs.etag},tried:null};
 return same(m.raw,theirs.raw)?plain:{...r,raw:m.raw,base:theirs.raw,etag:theirs.etag,clash:null,tried:null,refused:null};
}

async function pull(ledger,client,tell){
 const books=await client.books();
 const had=new Map();for(const r of ledger.map.values())if(r.etag)had.set(bookOf(r.href),(had.get(bookOf(r.href))||0)+1);
 const suspicious=()=>{throw Error("GoreeCloud DAV says that your contacts are all gone. That may be a fault, so Contacts keeps them here and changes nothing. Look in DAV first.");};
 if(!books.length&&[...had.values()].reduce((a,b)=>a+b,0)>=MANY_GONE)suspicious();
 const there=new Map(),want=[];
 for(const b of books){
  const versions=await client.versions(b.href);
  if(!versions.size&&(had.get(b.href)||0)>=MANY_GONE)suspicious();
  for(const [href,v] of versions){there.set(href,v);const r=ledger.map.get(href);if(!r||(r.clash?r.clash.etag:r.etag)!==v.etag||r.dirty==="sent")want.push({href,...v});}
 }
 let done=ledger.map.size?0:there.size-want.length;const all=ledger.map.size?want.length:there.size;tell?.({done,all});
 for await(const part of client.cards(want)){
  for(const [href,theirs] of part)if(!theirs)there.delete(href);
  // Somebody may have changed a contact here while the answer was on its way. The newest record counts.
  await ledger.turn(()=>{const put=[],gone=[];for(const [href,theirs] of part){const r=ledger.map.get(href),n=meet(r,theirs);if(n)put.push(n);else if(r)gone.push(href);}return {put,gone};});
  done+=part.size;tell?.({done,all});
 }
 await ledger.turn(()=>{
  const put=[],gone=[],home=books.find(b=>b.writable)?.href;
  for(const r of ledger.map.values()){
   if(r.href.startsWith(HERE)){
    // Kept here before there was an account. It goes into the first address book, and somebody who is there already is put together.
    if(!home)continue;
    const uid=values(r.raw,"UID")[0],there=[...ledger.map.values()].find(x=>x.href.startsWith(home)&&x.dirty!=="delete"&&values(x.raw,"UID")[0]===uid),here={...r,href:there?.href||home+r.href.slice(HERE.length),etag:null,base:null,dirty:"save",refused:null};
    put.push(there?meet(here,there):here);gone.push(r.href);
   }else if(!there.has(r.href)&&(r.etag||r.dirty==="sent"||r.tried&&r.dirty==="delete")){const n=meet(r,null);if(n)put.push(n);else gone.push(r.href);}
  }
  return {put,gone,meta:JSON.stringify(books)!==JSON.stringify(ledger.books)?{books}:null};
 });
 if(![...books].some(b=>b.writable)&&[...ledger.map.keys()].some(h=>h.startsWith(HERE)))throw Error("There is no address book in GoreeCloud DAV that you can change. Add one there first.");
}

// Changes one record to what work makes of it, if it is still there.
const turn=(ledger,href,work)=>ledger.turn(()=>{const r=ledger.map.get(href),n=r&&work(r);return n?{put:[n]}:null;});
async function push(ledger,client){
 let sent=0,again=false;const writable=new Map(ledger.books.map(b=>[b.href,b.writable]));
 for(const {href} of ledger.waiting().sort((a,b)=>a.at-b.at)){
  const r=ledger.map.get(href);if(!r||r.clash||r.refused||r.dirty!=="save"&&r.dirty!=="delete")continue;
  try{
   if(writable.get(bookOf(href))!==true)throw new Refused(writable.has(bookOf(href))?"This address book is read only for you.":"This address book is not there any more.");
   if(r.dirty==="delete"){if(r.etag)await client.remove(href,r.etag);await ledger.turn(()=>ledger.map.get(href)?.dirty==="delete"?{gone:[href]}:null);}
   else{
    const raw=r.raw;await turn(ledger,href,x=>({...x,tried:raw}));
    await client.write(href,raw,r.etag);
    await turn(ledger,href,x=>x.dirty==="delete"?{...x,base:raw}:{...x,base:raw,tried:raw,dirty:x.raw===raw?"sent":"save"});
   }
   sent++;
  }catch(e){
   if(e instanceof RevisionConflict){again=true;continue;}
   if(!(e instanceof Refused))throw e;
   await turn(ledger,href,x=>({...x,refused:e.message}));
  }
 }
 return sent>0||again;
}

export async function sync(ledger,client,tell){
 for(let round=0;round<ROUNDS;round++){
  await pull(ledger,client,round?null:tell);
  if(!await push(ledger,client)){await ledger.note({last:Date.now()});return;}
 }
 throw Error("Contacts keep changing in DAV at the moment. The rest is sent later.");
}
