// Three versions of one contact: what both sides knew, what was changed here, and what was changed elsewhere. No DOM, no network, no storage.
// Changes that fit are put together. Only when both sides changed the same detail differently does a person have to choose.
import {unfold,key,unesc,fold,values} from "./cards.js";
import {typeLabel} from "./labeled.js";
import {formatDay} from "./person.js";

const FRAME=["BEGIN","VERSION","UID","END"],THEIRS=["REV","PRODID"];
const MANY=new Set(["TEL","EMAIL","URL","ADR","IMPP","RELATED","CATEGORIES","MEMBER","X-ADDRESSBOOKSERVER-MEMBER","X-ABRELATEDNAMES","X-SOCIALPROFILE"]);
const NAMES={N:"Name",FN:"Name",NICKNAME:"Nickname",TITLE:"Job title",ORG:"Organization",BDAY:"Birthday",ANNIVERSARY:"Anniversary","X-GOREECLOUD-ANNIVERSARY":"Anniversary",NOTE:"Note",PHOTO:"Photo",TEL:"Phone",EMAIL:"Email",URL:"Website",ADR:"Address"};
const groupOf=l=>/^([A-Za-z0-9-]+)\.[A-Za-z0-9-]+[;:]/.exec(l)?.[1]??"";
// The same line in another spelling counts as the same: capitals of names and types, the order of types, the number of a group.
function plain(line){
 const at=line.search(/:(?=(?:[^"]*"[^"]*")*[^"]*$)/),i=at<0?line.indexOf(":"):at,[,...params]=line.slice(0,i).split(";");
 const said=params.flatMap(p=>{const [n,...v]=p.split("=");return v.length?v.join("=").replace(/"/g,"").split(",").map(x=>n.toUpperCase()+"="+x.toUpperCase()):["TYPE="+n.toUpperCase()];}).sort();
 return key(line)+";"+said.join(";")+":"+line.slice(i+1);
}
const lines=raw=>unfold(raw||"").filter(l=>!FRAME.includes(key(l)));
const told=l=>THEIRS.includes(key(l))?"":plain(l);
export const same=(a,b)=>{const t=r=>JSON.stringify([values(r,"UID")[0],...lines(r).map(told).filter(Boolean).sort()]);return a===b||t(a)===t(b);};

// What a has and b does not, one for one, so that two equal lines count twice.
function less(a,b){const left=b.map(plain);return a.filter(l=>{const i=left.indexOf(plain(l));if(i<0)return true;left.splice(i,1);return false;});}
const wordsOf=(k,ls)=>ls.map(l=>{const v=unesc(l.slice(l.indexOf(":")+1)).trim();return k==="PHOTO"?"A photo":["BDAY","ANNIVERSARY","X-GOREECLOUD-ANNIVERSARY"].includes(k)?formatDay(/^\d{8}$/.test(v)?v.slice(0,4)+"-"+v.slice(4,6)+"-"+v.slice(6):v):k==="ADR"?v.split(";").filter(Boolean).join(", "):k==="ORG"?v.split(";").filter(Boolean).join(", "):v.replace(/^(tel|mailto):/i,"");}).filter(Boolean).join(", ");
const typeOf=l=>{const t=/;(?:TYPE=)?"?([A-Za-z]+)/i.exec(l.split(":",1)[0])?.[1];return t&&t.toUpperCase()!=="PREF"&&t.toUpperCase()!=="VALUE"?typeLabel(t.toUpperCase())+" ":"";};

// A line of an own label ("item1.TEL" and "item1.X-ABLabel") is found by its group. Two sides may both have made an "item1" for different things.
function apartGroups(mine,base,theirs){
 const known=new Set(base.map(groupOf)),taken=new Set([...base,...theirs].map(groupOf).filter(Boolean)),next=new Map();
 return mine.map(l=>{const g=groupOf(l);if(!g||known.has(g)||!theirs.some(t=>groupOf(t)===g))return l;
  if(!next.has(g)){let n=1;while(taken.has("item"+n)||mine.some(m=>groupOf(m)==="item"+n))n++;taken.add("item"+n);next.set(g,"item"+n);}
  return next.get(g)+l.slice(g.length);});
}

// The new value that stands where an old one stood: one of the same type if there is one, otherwise the first.
function instead(pool,old){
 const types=l=>plain(l).split(":",1)[0].replace(/;?TYPE=PREF|;?PREF=[^;]*/g,""),i=Math.max(0,pool.findIndex(l=>types(l)===types(old)));
 return pool.splice(i,1)[0];
}
// take: {detail: "mine" | "theirs"} for what both changed. Returns {raw, open, also}: open names what still has to be chosen, and then raw is null.
// also names what only the other side changed and what fits by itself.
export function merge(base,mine,theirs,take={}){
 const B=lines(base),T=lines(theirs),M=apartGroups(lines(mine),B,T),out=[],open=new Map(),also=new Set();
 const of=(ls,k)=>ls.filter(l=>key(l)===k);
 function settle(k,id,label,a,t){
  if(!a&&!t||a&&t&&plain(a)===plain(t))return a??t;
  if(take[id]==="mine")return a;if(take[id]==="theirs")return t;
  const says=l=>l&&wordsOf(k,[l])||"Removed";
  // Name parts and the full name are one question, told by the full name.
  if(!open.has(id)||k==="FN")open.set(id,{id,label,mine:says(a),theirs:says(t)});
 }
 for(const k of new Set([...T,...M,...B].map(key))){
  const b=of(B,k),m=of(M,k),t=of(T,k),gone=less(b,m),lost=less(b,t),added=less(m,b),came=less(t,b);
  if((came.length||lost.length)&&!THEIRS.includes(k)&&(less(t,m).length||less(m,t).length))also.add(k);
  if(THEIRS.includes(k)||!added.length&&!gone.length){out.push(...t);continue;}
  if(!came.length&&!lost.length||!less(m,t).length&&!less(t,m).length){out.push(...m);continue;}
  if(!MANY.has(k)&&!k.startsWith("X-")&&Math.max(b.length,m.length,t.length)<2){const l=settle(k,k==="FN"?"N":k,NAMES[k]||"A detail of another app",m[0],t[0]);if(l)out.push(l);continue;}
  // Both may add, and what one side removed stays removed. Only an old value that both replaced has to be chosen, each one on its own.
  const both=less(gone,less(gone,lost)),chosen=both.map((old,i)=>{
   const a=instead(added,old),c=instead(came,old),kind=typeOf(old);
   return settle(k,k+":"+i,k==="TEL"?(kind+"phone").replace(/^./,x=>x.toUpperCase()):k==="EMAIL"?(kind+"email").replace(/^./,x=>x.toUpperCase()):NAMES[k]||"A detail of another app",a,c);
  }).filter(Boolean);
  out.push(...less(less(b,gone),lost),...came,...less(added,came),...chosen);
 }
 const told=[...new Set([...also].filter(k=>![...open.keys()].some(id=>id===(k==="FN"?"N":k)||id.startsWith(k+":"))).map(k=>NAMES[k]||"Other details"))];
 if(open.size)return {raw:null,open:[...open.values()],also:told};
 // The order of the other side stays, and what is new comes after it.
 const left=new Set(out),frame=unfold(theirs||mine),ordered=[];
 for(const l of [...T,...M])if(left.delete(l))ordered.push(l);
 const seen=[...ordered],rest=out.filter(l=>{const i=seen.indexOf(l);if(i<0)return true;seen.splice(i,1);return false;});
 return {raw:[...frame.filter(l=>["BEGIN","VERSION","UID"].includes(key(l))),...ordered,...rest,frame.at(-1)].map(fold).join("\r\n")+"\r\n",open:[],also:told};
}
// The same contact as a second person: everything stays, only the identifier is new.
export const asNew=raw=>{const uid=crypto.randomUUID();return unfold(raw).map(l=>key(l)==="UID"?"UID:"+uid:l).map(fold).join("\r\n")+"\r\n";};
