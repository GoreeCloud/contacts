import {unfold,key,values} from './cards.js';
import {seal} from './offline-envelope.js';
export async function encryptedBook(cards,password){const bytes=new TextEncoder().encode(exportBook(cards));try{return await seal(bytes,password);}finally{bytes.fill(0);}}
export function exportBook(cards){
  if(!Array.isArray(cards)||!cards.length)throw Error("No entries to export.");
  const seen=new Set();let size=0;const parts=[];
  for(const c of cards){
    if(!c.href||seen.has(c.href))throw Error("Duplicate or missing resource identity.");
    seen.add(c.href);
    const raw=c.raw;
    if(typeof raw!=="string"||raw.includes("\0")||/\r(?!\n)/.test(raw))throw Error("Unsupported vCard export data.");
    const lines=unfold(raw);
    if(lines[0]?.toUpperCase()!=="BEGIN:VCARD"||lines.at(-1)?.toUpperCase()!=="END:VCARD"||lines.filter(l=>key(l)==="BEGIN"||key(l)==="END").length!==2||values(raw,"UID").length!==1||!values(raw,"UID")[0]||!["3.0","4.0"].includes(values(raw,"VERSION")[0]))throw Error("Incomplete or unsupported vCard; export cancelled.");
    const normalized=raw.replace(/\r?\n/g,"\r\n").replace(/(?:\r\n)+$/,"")+"\r\n";
    size+=new TextEncoder().encode(normalized).length;
    if(size>16*1024*1024)throw Error("Address book exceeds export limit.");
    parts.push(normalized);
  }
  return parts.join("");
}
