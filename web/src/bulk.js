import {readCard,IMPORT_LIMIT,importPath} from './import.js';
export const BULK_LIMIT=4*1024*1024, BULK_COUNT=50;
export function readBatch(bytes){
 if(!bytes.byteLength||bytes.byteLength>BULK_LIMIT)throw Error("Unsupported import size (4 MiB maximum).");
 let raw;try{raw=new TextDecoder("utf-8",{fatal:true}).decode(bytes);}catch{throw Error("Unsupported encoding: use UTF-8 vCard.");}
 const encoder=new TextEncoder(),cards=[],uids=new Set();let current=null;
 for(const line of raw.split(/\r?\n/)){
   if(line.toUpperCase()==="BEGIN:VCARD"){if(current)throw Error("Unsupported nested vCard.");current=[line];continue;}
   if(current===null){if(line.trim())throw Error("Unsupported content outside vCard.");continue;}
   current.push(line);
   if(line.toUpperCase()!=="END:VCARD")continue;
   if(cards.length>=BULK_COUNT)throw Error("Unsupported import: maximum 50 contacts.");
   const card=readCard(encoder.encode(current.join("\r\n")+"\r\n"));current=null;
   if(uids.has(card.uid))throw Error("Unsupported file: repeated UID in import.");
   uids.add(card.uid);cards.push(card);
 }
 if(current||!cards.length)throw Error("Unsupported incomplete or empty vCard file.");
 if(cards.reduce((n,c)=>n+encoder.encode(c.raw).length,0)>BULK_LIMIT)throw Error("Unsupported normalized import size.");
 return cards;
}
export function planBatch(cards,existing){
 const seen=new Set(existing.map(c=>c.uid));
 return {ready:cards.filter(c=>!seen.has(c.uid)),skipped:cards.filter(c=>seen.has(c.uid))};
}
// Sequential conditional writes bound server load. Stop on first uncertain outcome.
export async function executeBatch(cards,existing,write){
 if(!cards.length||cards.length>BULK_COUNT)throw Error("Unsupported import count.");
 const validated=readBatch(new TextEncoder().encode(cards.map(c=>c.raw).join("")));
 const plan=planBatch(validated,existing);let added=0;
 for(const card of plan.ready){
   try{await write(card);added++;}
   catch{return {added,skipped:plan.skipped.length,uncertain:1,notAttempted:plan.ready.length-added-1};}
 }
 return {added,skipped:plan.skipped.length,uncertain:0,notAttempted:0};
}
export function batchSummary(r){
 return "Import: "+r.added+" confirmed added, "+r.skipped+" existing UID skipped, "+r.uncertain+" unconfirmed, "+r.notAttempted+" not attempted."+ (r.uncertain?" Refresh before retrying; the interrupted write may have succeeded.":"");
}
