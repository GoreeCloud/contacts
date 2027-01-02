// The contacts in this browser's own storage, encrypted. The key can be used here and never be read out, not even by this page.
// It lies in the same storage, so it protects a copy of single files, not against somebody who has the whole browser profile.
import {Stale} from "./ledger.js";
const NAME="goreecloud-contacts",KEEP="keep",CARDS="cards";
const text=new TextEncoder(),back=new TextDecoder();
const asked=r=>new Promise((ok,no)=>{r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error);});
const finished=tx=>new Promise((ok,no)=>{tx.oncomplete=ok;tx.onabort=()=>no(tx.error||Error("aborted"));});
export const FULL="This device has no room for that. Nothing was saved. Free some space and try again.";
export class Vault{
 constructor(db,key){this.kept=true;this.db=db;this.key=key;this.ids=new Map();this.others=null;
  this.channel=new BroadcastChannel(NAME);this.channel.onmessage=()=>this.others?.();
  // A newer version in another tab may need to rebuild the storage.
  db.onversionchange=()=>db.close();}
 static async open(){
  const ask=indexedDB.open(NAME,1);ask.onupgradeneeded=()=>{ask.result.createObjectStore(KEEP);ask.result.createObjectStore(CARDS);};
  const db=await asked(ask);
  let key=await asked(db.transaction(KEEP).objectStore(KEEP).get("key"));
  if(!key){
   // Two tabs may do this at the same moment. The first key counts.
   const made=await crypto.subtle.generateKey({name:"AES-GCM",length:256},false,["encrypt","decrypt"]),tx=db.transaction(KEEP,"readwrite"),store=tx.objectStore(KEEP),done=finished(tx);
   key=await asked(store.get("key"));if(!key){store.put(made,"key");key=made;}await done;
  }
  return new Vault(db,key);
 }
 // The name of a box goes into its seal, so that boxes can't be swapped.
 async lock(name,value){const iv=crypto.getRandomValues(new Uint8Array(12));return {iv,data:await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:text.encode(name)},this.key,text.encode(JSON.stringify(value)))};}
 async unlock(name,box){return JSON.parse(back.decode(await crypto.subtle.decrypt({name:"AES-GCM",iv:box.iv,additionalData:text.encode(name)},this.key,box.data)));}
 async read(){
  const tx=this.db.transaction([KEEP,CARDS]),keep=tx.objectStore(KEEP),cards=tx.objectStore(CARDS);
  const [key,rev,meta,names,boxes]=await Promise.all([asked(keep.get("key")),asked(keep.get("rev")),asked(keep.get("meta")),asked(cards.getAllKeys()),asked(cards.getAll())]);
  // Signing out in another tab made a new key.
  this.key=key;
  const records=await Promise.all(boxes.map((b,i)=>this.unlock(names[i],b)));
  this.ids=new Map(records.map((r,i)=>[r.href,names[i]]));
  return {rev:rev||0,meta:meta?await this.unlock("meta",meta):{},records};
 }
 async write({rev,meta,records=[],gone=[]}){
  const made=new Map(records.filter(r=>!this.ids.has(r.href)).map(r=>[r.href,crypto.randomUUID()])),name=h=>this.ids.get(h)||made.get(h);
  const box=meta&&await this.lock("meta",meta),boxes=await Promise.all(records.map(r=>this.lock(name(r.href),r)));
  let stale=false;
  try{
   const tx=this.db.transaction([KEEP,CARDS],"readwrite",{durability:"strict"}),keep=tx.objectStore(KEEP),cards=tx.objectStore(CARDS),done=finished(tx),now=keep.get("rev");
   now.onsuccess=()=>{
    if((now.result||0)!==rev){stale=true;tx.abort();return;}
    keep.put(rev+1,"rev");if(box)keep.put(box,"meta");
    for(const h of gone){const n=name(h);if(n)cards.delete(n);}records.forEach((r,i)=>cards.put(boxes[i],name(r.href)));
   };
   await done;
  }catch(e){if(stale)throw new Stale();throw Error(e?.name==="QuotaExceededError"?FULL:"Contacts couldn't save this on the device. Close Contacts, open it again and try once more.");}
  for(const h of gone)this.ids.delete(h);for(const [h,n] of made)this.ids.set(h,n);
  this.channel.postMessage(0);return rev+1;
 }
 // Everything goes, the key as well, and then nobody can read what may still lie in old parts of the storage.
 async wipe(){
  const made=await crypto.subtle.generateKey({name:"AES-GCM",length:256},false,["encrypt","decrypt"]),tx=this.db.transaction([KEEP,CARDS],"readwrite",{durability:"strict"}),keep=tx.objectStore(KEEP),now=keep.get("rev");
  now.onsuccess=()=>{keep.clear();tx.objectStore(CARDS).clear();keep.put((now.result||0)+1,"rev");keep.put(made,"key");};
  await finished(tx);this.key=made;this.ids=new Map();this.channel.postMessage(0);
 }
 close(){this.channel.close();this.db.close();}
}
