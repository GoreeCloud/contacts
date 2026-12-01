import {open,MAX_BYTES} from "./offline-envelope.js";
import {readCard} from "./import.js";
import {unfold,key,values} from "./cards.js";
import {BULK_COUNT,BULK_LIMIT} from "./bulk.js";
import {parseGroup} from "./group-recovery.js";
export const MAX_FILE=MAX_BYTES+48,MAX_RECORDS=500;
export async function unlockBackup(envelope,password){
 let plain;try{plain=await open(envelope,password);}catch{throw Error("Unsupported backup, wrong passphrase or damaged file.");}
 try{return parseBackup(plain);}finally{plain.fill(0);}
}
export function parseBackup(bytes){
 if(!(bytes instanceof Uint8Array)||bytes.length<1||bytes.length>MAX_BYTES)throw Error("Unsupported backup size.");
 let raw;try{raw=new TextDecoder("utf-8",{fatal:true}).decode(bytes);}catch{throw Error("Unsupported backup encoding.");}
 if(raw.includes("\0")||/\r(?!\n)/.test(raw))throw Error("Unsupported backup control characters.");
 const contacts=[],groupCards=[],uids=new Set(),encoder=new TextEncoder();let groups=0,unsupported=0,count=0,current=null;
 // Iterate lines without allocating an array for an arbitrarily large number of line breaks.
 for(let pos=0;pos<=raw.length;){
  const next=raw.indexOf("\n",pos),end=next<0?raw.length:next;
  const line=raw.slice(pos,end).replace(/\r$/,"");pos=next<0?raw.length+1:next+1;
  if(line.toUpperCase()==="BEGIN:VCARD"){if(current!==null)throw Error("Unsupported nested backup record.");current=[line];continue;}
  if(current===null){if(line.trim())throw Error("Unsupported backup content outside vCard.");continue;}
  if(current.length>=32768)throw Error("Unsupported backup record line count.");
  current.push(line);
  if(line.toUpperCase()!=="END:VCARD")continue;
  if(++count>MAX_RECORDS)throw Error("Unsupported backup: maximum 500 records.");
  const record=current.join("\r\n")+"\r\n";current=null;const lines=unfold(record);
  if(lines.filter(l=>["BEGIN","END"].includes(key(l))).length!==2)throw Error("Unsupported backup record boundaries.");
  const uid=values(record,"UID");
  if(uid.length!==1||!uid[0].trim()||uids.has(uid[0]))throw Error("Unsupported backup: missing or repeated UID.");
  uids.add(uid[0]);
  const kinds=[...values(record,"KIND"),...values(record,"X-ADDRESSBOOKSERVER-KIND")];
  if(kinds.some(k=>k.toLowerCase()==="group")||lines.some(l=>["MEMBER","X-ADDRESSBOOKSERVER-MEMBER"].includes(key(l)))){groups++;try{groupCards.push(parseGroup(record));}catch{}continue;}
  const data=encoder.encode(record);try{contacts.push(readCard(data));}catch{unsupported++;}finally{data.fill(0);}
 }
 if(current!==null||!count)throw Error("Unsupported incomplete or empty backup.");
 return {contacts,groups,unsupported,groupCards};
}
export function withinRecoveryLimits(cards){return cards.length>0&&cards.length<=BULK_COUNT&&cards.reduce((n,c)=>n+new TextEncoder().encode(c.raw).length,0)<=BULK_LIMIT;}
