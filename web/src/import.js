import {parse,unfold,key,values} from './cards.js';
import {photoEncodingAllowed} from './photo.js';
export const IMPORT_LIMIT=512*1024;
export function readCard(bytes){
 if(bytes.byteLength<1||bytes.byteLength>IMPORT_LIMIT)throw Error("Unsupported vCard size (512 KiB maximum).");
 let raw;try{raw=new TextDecoder("utf-8",{fatal:true}).decode(bytes);}catch{throw Error("Unsupported encoding: use UTF-8 vCard.");}
 if(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202A-\u202E\u2066-\u2069]/u.test(raw)||/\r(?!\n)/.test(raw))throw Error("Unsupported vCard control characters.");
 const lines=unfold(raw);
 if(lines[0]?.toUpperCase()!=="BEGIN:VCARD"||lines.at(-1)?.toUpperCase()!=="END:VCARD"||lines.filter(l=>["BEGIN","END"].includes(key(l))).length!==2||lines.some(l=>!l.includes(":")))throw Error("This file does not hold exactly one contact. For more, choose Import several contacts.");
 const versions=values(raw,"VERSION"),uids=values(raw,"UID"),names=values(raw,"FN");
 if(versions.length!==1||!["3.0","4.0"].includes(versions[0])||uids.length!==1||!uids[0].trim()||uids[0].length>200||names.length!==1||!names[0].trim()||names[0].length>300)throw Error("Unsupported vCard: one VERSION, UID and FN required.");
 if(versions[0]==="4.0"&&lines.some(l=>key(l)==="PHOTO"))throw Error("Unsupported vCard 4.0 photo import on this server; original file retained.");
 if(!lines.every(photoEncodingAllowed))throw Error("Unsupported encoded properties; use a plain UTF-8 vCard.");
 const kinds=[...values(raw,"KIND"),...values(raw,"X-ADDRESSBOOKSERVER-KIND")];
 if(kinds.some(k=>k.toLowerCase()!=="individual")||lines.some(l=>["MEMBER","X-ADDRESSBOOKSERVER-MEMBER"].includes(key(l))))throw Error("Unsupported group or non-individual card.");
 const normalized=raw.replace(/\r?\n/g,"\r\n").replace(/(?:\r\n)+$/,"")+"\r\n";
 if(new TextEncoder().encode(normalized).length>IMPORT_LIMIT)throw Error("Unsupported normalized vCard size.");
 return {...parse(normalized),raw:normalized};
}
export async function importPath(book,uid){const hash=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(uid));return book+"import-"+Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,"0")).join("")+".vcf";}
export function assertImportNew(card,existing){if(existing.some(x=>x.uid===card.uid))throw Error("This contact is already in the address book. Nothing was changed.");}
