import {parse,unfold,key,values} from "./cards.js";
import {eligible} from "./transfer.js";
const uid=/^[A-Za-z0-9._@+-]{1,200}$/,strongTag=/^"[^"\r\n]{1,512}"(?![\s\S])/;
export const MAX_GROUP_BYTES=64*1024,MAX_MEMBERS=50;
export function parseGroup(raw){
 if(typeof raw!=="string"||new TextEncoder().encode(raw).length<1||new TextEncoder().encode(raw).length>MAX_GROUP_BYTES||
 /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u202A-\u202E\u2066-\u2069]/u.test(raw)||/\r(?!\n)/.test(raw))throw Error("Unsupported group record.");
 const lines=unfold(raw);
 if(lines[0]!=="BEGIN:VCARD"||lines.at(-1)!=="END:VCARD")throw Error("Unsupported group boundaries.");
 const versions=values(raw,"VERSION"),version=versions[0],kind=version==="3.0"?"X-ADDRESSBOOKSERVER-KIND":version==="4.0"?"KIND":null;
 if(versions.length!==1||!kind)throw Error("Unsupported group version.");
 const member=version==="3.0"?"X-ADDRESSBOOKSERVER-MEMBER":"MEMBER",allowed=new Set(["BEGIN","END","VERSION","UID","FN","N","NOTE","REV","PRODID",kind,member]),seen=new Set();
 for(const line of lines){const i=line.indexOf(":"),k=line.slice(0,i);if(i<1||!allowed.has(k)||k!==member&&seen.has(k))throw Error("Unsupported group properties.");seen.add(k);}
 if(!lines.includes(kind+":group"))throw Error("Unsupported group kind.");
 const g=parse(raw);
 if(!g.group||!uid.test(g.uid)||!lines.includes("UID:"+g.uid)||values(raw,"FN").length!==1||!g.name.trim()||g.name.length>300||/[\u0000-\u001F\u007F-\u009F]/u.test(g.name))throw Error("Unsupported group identity.");
 const prefix=member+":urn:uuid:",members=lines.filter(l=>l.startsWith(member+":")).map(l=>{if(!l.startsWith(prefix)||!uid.test(l.slice(prefix.length)))throw Error("Unsupported group member.");return l.slice(prefix.length);});
 if(members.length>MAX_MEMBERS||new Set(members).size!==members.length||members.includes(g.uid)||JSON.stringify(members)!==JSON.stringify(g.members))throw Error("Unsupported group membership.");
 return g;
}
function memberIdentity(card,id){
 const kinds=[...values(card.raw,"KIND"),...values(card.raw,"X-ADDRESSBOOKSERVER-KIND")];
 return JSON.stringify(values(card.raw,"UID"))===JSON.stringify([id])&&kinds.length<=1&&kinds.every(k=>k.toLowerCase()==="individual")&&!unfold(card.raw).some(l=>["MEMBER","X-ADDRESSBOOKSERVER-MEMBER"].includes(key(l)));
}
export function previewGroups(groups,fresh){
 const byUid=new Map(),hrefCounts=new Map();
 for(const c of fresh){if(!byUid.has(c.uid))byUid.set(c.uid,[]);byUid.get(c.uid).push(c);hrefCounts.set(c.href,(hrefCounts.get(c.href)||0)+1);}
 return groups.map(g=>{
  const group=parseGroup(g.raw);
  if(byUid.has(group.uid))return {group,members:[],status:"Already here",ready:false};
  const members=group.members.map(id=>{const matches=byUid.get(id)||[],c=matches[0];return matches.length===1&&eligible(c)&&strongTag.test(c.etag||"")&&hrefCounts.get(c.href)===1&&memberIdentity(c,id)?c:null;});
  if(members.some(c=>!c))return {group,members:[],status:"Can't be restored yet: someone in it is missing, archived or in Trash here",ready:false};
  return {group,members,status:"Ready",ready:true};
 });
}
export function verifyGroup(plan,fresh){
 const latest=previewGroups([plan.group],fresh)[0],identity=members=>JSON.stringify(members.map(c=>[c.uid,c.href,c.etag,c.raw]));
 if(!plan.ready||!latest.ready||latest.group.raw!==plan.group.raw||identity(latest.members)!==identity(plan.members))throw Error("Contact changed elsewhere. Reopen backup and review group members.");
 return latest.group;
}
export function groupConfirmed(group,latest){
 const matches=latest.filter(c=>c.uid===group.uid),g=matches[0];
 if(matches.length!==1)return false;
 let validated;try{validated=parseGroup(g.raw);}catch{return false;}
 return g.group&&g.name===validated.name&&JSON.stringify(g.members)===JSON.stringify(validated.members)&&validated.uid===group.uid&&validated.name===group.name&&validated.members.length===group.members.length&&JSON.stringify([...validated.members].sort())===JSON.stringify([...group.members].sort());
}
