// What the person view shows, worked out from a parsed card. No DOM, no network, no storage.
import {labeledRows} from "./cards.js";
import {typeLabel} from "./labeled.js";

export const TINTS=6;
// The same person keeps the same color between visits, because it comes from the card's own identifier.
export function tint(card){
 let n=0;for(const ch of card.uid||card.href||card.name)n=(n*31+ch.codePointAt(0))>>>0;
 return n%TINTS;
}
export function initials(name){
 const words=String(name??"").normalize("NFC").split(/\s+/u).map(w=>Array.from(w).find(ch=>/[\p{L}\p{N}]/u.test(ch))).filter(Boolean);
 return words.length?(words[0]+(words.length>1?words.at(-1):"")).toUpperCase():"?";
}

// Links are made only from plain values. Anything else stays readable text without an action.
export function dialTarget(value){
 const v=String(value??"").trim().replace(/^tel:/i,"");
 if(!/^\+?[0-9().\s-]+$/.test(v))return "";
 const digits=v.replace(/[^0-9]/g,"");
 return digits.length>=3&&digits.length<=15?(v.startsWith("+")?"+":"")+digits:"";
}
export function mailTarget(value){
 const v=String(value??"").trim().replace(/^mailto:/i,"");
 if(v.length>254||!/^[^\s@<>,;:"\\]+@[^\s@<>,;:"\\]+$/.test(v)||/[\u0000-\u001f\u007f]/.test(v))return "";
 const at=v.indexOf("@");
 return encodeURIComponent(v.slice(0,at))+"@"+encodeURIComponent(v.slice(at+1));
}
export function webTarget(value){
 const v=String(value??"").trim();
 if(!/^https?:\/\//i.test(v)||/[\s\u0000-\u001f\u007f]/.test(v))return "";
 try{const u=new URL(v);return !u.username&&!u.password&&["http:","https:"].includes(u.protocol)?u.href:"";}catch{return "";}
}
export function formatDay(value,locale){
 const m=/^(\d{4})-(\d{2})-(\d{2})$/.exec(value);if(!m)return value;
 const d=new Date(0);d.setUTCFullYear(+m[1],+m[2]-1,+m[3]);
 if(d.getUTCMonth()!==+m[2]-1||d.getUTCDate()!==+m[3])return value;
 return d.toLocaleDateString(locale,{year:"numeric",month:"long",day:"numeric",timeZone:"UTC"});
}
export function formatAddress(parts){
 const [box,extra,street,city,region,postal,country]=parts.map(p=>p.trim());
 return [box,extra,street,city,[region,postal].filter(Boolean).join(" "),country].filter(Boolean).join(", ");
}
const first=(rows,make)=>{for(const r of [...rows.filter(r=>r.preferred),...rows.filter(r=>!r.preferred)]){const t=make(r.value);if(t)return t;}return "";};
export function contactLinks(card){
 const phones=labeledRows(card,"TEL").filter(r=>r.value.trim()),mails=labeledRows(card,"EMAIL").filter(r=>r.value.trim());
 const voice=phones.filter(r=>!["FAX","PAGER"].includes(r.type)),mobile=voice.filter(r=>r.type==="CELL");
 return {call:first(voice,dialTarget),message:first(mobile,dialTarget)||first(voice,dialTarget),email:first(mails,mailTarget)};
}
const kind=(row,fallback)=>[row.type?typeLabel(row.type):fallback,row.preferred&&"preferred"].filter(Boolean).join(", ");
export function facts(card,locale){
 const rows=[];
 const add=(icon,value,label,copy,href="",external=false)=>{const v=value.trim();if(v)rows.push({icon,value:v,shown:external?v.replace(/^https:\/\/(?=.)/i,"").replace(/\/$/,""):v,label,copy,href,external});};
 for(const r of labeledRows(card,"TEL")){const t=["FAX","PAGER"].includes(r.type)?"":dialTarget(r.value);add("phone",r.value.trim().replace(/^tel:/i,""),kind(r,"Phone"),"phone number",t&&"tel:"+t);}
 for(const r of labeledRows(card,"EMAIL")){const t=mailTarget(r.value);add("mail",r.value.trim().replace(/^mailto:/i,""),kind(r,"Email"),"email address",t&&"mailto:"+t);}
 for(const a of card.addresses??[])add("map-pin",formatAddress(a.parts),a.type?a.type[0].toUpperCase()+a.type.slice(1):"Address","address");
 for(const w of card.websites??[])add("link",w,"Website","website",webTarget(w),true);
 if(card.birthday)add("cake",formatDay(card.birthday,locale),"Birthday","birthday");
 if(card.anniversary)add("heart",formatDay(card.anniversary,locale),"Anniversary","anniversary");
 for(const r of card.relationships??[])add("users",r.name,r.type[0].toUpperCase()+r.type.slice(1),"name");
 return rows;
}
export const headline=card=>[card.title,card.org].map(v=>(v??"").trim()).filter(Boolean).join(" · ");
export const groupsOf=(card,groups)=>card.uid?groups.filter(g=>g.members.includes(card.uid)):[];
