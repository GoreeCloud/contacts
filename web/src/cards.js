import {parseName,encodeName} from "./names.js";
import {parseLabeled,encodeLabeled} from "./labeled.js";
import {photoChange} from "./photo.js";
import {parseDetails,detailChanges,keepDetail} from "./details.js";
export const unfold = s => s.replace(/\r?\n[ \t]/g,"").split(/\r?\n/).filter(Boolean);
export const esc = s => String(s).replace(/\\/g,"\\\\").replace(/\r\n|\r|\n/g,"\\n").replace(/;/g,"\\;").replace(/,/g,"\\,");
export const unesc = s => s.replace(/\\([nN,;\\])/g,(_,v)=>v.toLowerCase()==="n"?"\n":v);
export const key = line => line.split(":",1)[0].split(";",1)[0].split(".").pop().toUpperCase();
export const values = (raw,k) => unfold(raw).filter(l=>key(l)===k).map(l=>unesc(l.slice(l.indexOf(":")+1)));
const extra={nickname:"NICKNAME",title:"TITLE",websites:"URL",birthday:"BDAY",anniversary:"ANNIVERSARY",favorite:"X-GOREECLOUD-FAVORITE",archived:"X-GOREECLOUD-ARCHIVED",trashed:"X-GOREECLOUD-TRASHED"};
const annKeys=["ANNIVERSARY","X-GOREECLOUD-ANNIVERSARY"];
const displayDate=s=>/^\d{8}$/.test(s)?s.slice(0,4)+"-"+s.slice(4,6)+"-"+s.slice(6):s;
function dateValue(s,version){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||s.startsWith("0000"))throw Error("Enter a valid date (YYYY-MM-DD).");
 const d=new Date(s+"T00:00:00Z");if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==s)throw Error("Enter a valid date (YYYY-MM-DD).");
 return version==="4.0"?s.replaceAll("-",""):s;
}
function profile(raw){
 const v=k=>values(raw,k), text=k=>v(k)[0]||"";
 return {nickname:text("NICKNAME"),title:text("TITLE"),websites:v("URL"),birthday:displayDate(text("BDAY")),anniversary:displayDate(annKeys.map(text).find(Boolean)||""),favorite:v(extra.favorite).includes("TRUE"),archived:v(extra.archived).includes("TRUE"),trashed:v(extra.trashed).includes("TRUE")};
}
function profileChanges(data,old,version){
 const previous=old?profile(old.raw):{nickname:"",title:"",websites:[],birthday:"",anniversary:"",favorite:false,archived:false,trashed:false};
 const changed=new Set(), added=[];
 for(const [field,keyName] of Object.entries(extra)){
   const prior=previous[field],next=data[field]??prior;
   if(JSON.stringify(next)===JSON.stringify(prior))continue;
   const keys=field==="anniversary"?annKeys:[keyName];
   keys.forEach(k=>changed.add(k));
   if(field==="favorite"||field==="archived"||field==="trashed"){if(next===true)added.push(keyName+":TRUE");continue;}
   const existing=old?unfold(old.raw).filter(l=>keys.includes(key(l))):[];
   if(field!=="websites"&&existing.length>1)throw Error("Unsupported repeated profile property; original retained.");
   if(field==="websites"){
     for(const input of next){const v=input.trim();if(!v)continue;if(v.length>2048||!/^https?:\/\/[^\s\u0000-\u001f\u007f]+$/i.test(v))throw Error("Enter an HTTP or HTTPS website without spaces.");
       const url=new URL(v);if(!url.hostname||url.username||url.password)throw Error("Enter a website without credentials.");added.push("URL:"+v);}
   }else{
     const v=next.trim();if(!v)continue;if(v.length>300)throw Error("Enter a profile field of at most 300 characters.");
     if(field==="birthday"||field==="anniversary"){const k=field==="anniversary"?(existing.length?key(existing[0]):version==="4.0"?"ANNIVERSARY":"X-GOREECLOUD-ANNIVERSARY"):keyName;added.push(k+":"+dateValue(v,version));}
     else added.push(keyName+":"+esc(v));
   }
 }
 return {changed,added};
}
export function parse(raw) {
  const v=k=>values(raw,k);
  return {...profile(raw),...parseDetails(raw),raw,uid:v("UID")[0]||"",name:v("FN")[0]||"(Unnamed)",email:v("EMAIL"),phone:v("TEL"),org:v("ORG")[0]||"",note:v("NOTE")[0]||"",group:v("X-ADDRESSBOOKSERVER-KIND")[0]==="group"||v("KIND")[0]==="group",members:[...v("X-ADDRESSBOOKSERVER-MEMBER"),...v("MEMBER")].map(s=>s.replace(/^urn:uuid:/i,""))};
}
export function nameParts(card){return card.nameEdit??parseName(card.raw,unfold,key,unesc);}
export function labeledRows(card,k){return card[k==="TEL"?"phoneEdits":"emailEdits"]??parseLabeled(card.raw,k,values(card.raw||"","VERSION")[0]||"3.0",unfold,key,unesc);}
export function primaryLine(card){
 return card.group?card.members.length+" members":labeledRows(card,"TEL").find(r=>r.preferred&&r.value.trim())?.value||card.phone.find(v=>v.trim())||labeledRows(card,"EMAIL").find(r=>r.preferred&&r.value.trim())?.value||card.email.find(v=>v.trim())||card.org||"No details yet";
}
export function fold(line) {let result="",n=0;for(const ch of line){const b=new TextEncoder().encode(ch).length;if(n+b>75){result+="\r\n ";n=1;}result+=ch;n+=b;}return result;}
export function makeCard(data, old) {
  const name=data.name.trim();if(!name||name.length>300)throw Error("Enter a name (up to 300 characters).");
  const uid=old?.uid||crypto.randomUUID();
  if(old && !old.uid)throw Error("Cannot safely edit a card without UID.");
  const changed=new Set(data.group?["FN","X-ADDRESSBOOKSERVER-MEMBER","MEMBER"]:["FN",...["email","phone","org","note"].filter(k=>!old||JSON.stringify(data[k])!==JSON.stringify(old[k])).map(k=>({email:"EMAIL",phone:"TEL",org:"ORG",note:"NOTE"})[k])]);
  if(old&&name===old.name)changed.delete("FN");
  if(old&&data.group&&JSON.stringify(data.members)===JSON.stringify(old.members)){changed.delete("MEMBER");changed.delete("X-ADDRESSBOOKSERVER-MEMBER");}
  const extras=data.group?{changed:[],added:[]}:profileChanges(data,old,old?values(old.raw,"VERSION")[0]:"3.0");
  for(const k of extras.changed)changed.add(k);
  const photo=data.group?{changed:false,line:null}:photoChange(data.photoEdit,old?values(old.raw,"VERSION")[0]:"3.0");
  if(photo.changed)changed.add("PHOTO");
  const typed=[];
  if(!data.group)for(const [k,edits] of [["TEL",data.phoneEdits],["EMAIL",data.emailEdits]]){
    if(edits!=null){changed.add(k);typed.push(...encodeLabeled(old?.raw,k,edits,old?values(old.raw,"VERSION")[0]:"3.0",unfold,key,unesc,esc));}
  }
  const structured=!data.group&&data.nameEdit!=null?encodeName(old?.raw,data.nameEdit,unfold,key,unesc,esc):null;
  if(structured!==null||!old)changed.add("N");
  const details=data.group?{remove:new Map(),add:[]}:detailChanges(data,old?.raw,old?values(old.raw,"VERSION")[0]:"3.0");
  const lines=old?unfold(old.raw).filter(l=>key(l)!=="END"&&!changed.has(key(l))&&keepDetail(l,details.remove)):["BEGIN:VCARD","VERSION:3.0","UID:"+esc(uid)];
  if(!lines.some(l=>key(l)==="BEGIN")||!lines.some(l=>key(l)==="VERSION"))throw Error("Unsupported card.");
  if(changed.has("FN"))lines.push("FN:"+esc(name));if(structured!==null)lines.push(structured);else if(!old)lines.push("N:"+esc(name)+";;;;");
  if(data.group){if(!old)lines.push("X-ADDRESSBOOKSERVER-KIND:group");const k=old&&values(old.raw,"KIND")[0]==="group"?"MEMBER":"X-ADDRESSBOOKSERVER-MEMBER";for(const member of changed.has("MEMBER")?new Set(data.members||[]):[]){if(!/^[A-Za-z0-9._@+-]{1,200}$/.test(member))throw Error("Unsupported member UID.");lines.push(k+":urn:uuid:"+member);}}
  else for(const [field,k] of Object.entries({email:"EMAIL",phone:"TEL",org:"ORG",note:"NOTE"})){if(!changed.has(k)||(k==="TEL"&&data.phoneEdits!=null)||(k==="EMAIL"&&data.emailEdits!=null))continue;for(const v of Array.isArray(data[field])?data[field]:[data[field]])if(v?.trim())lines.push(k+":"+esc(v.trim()));}
  return [...lines,...extras.added,...details.add,...typed,...(photo.line?[photo.line]:[]),"END:VCARD"].map(fold).join("\r\n")+"\r\n";
}
