import {parse} from './cards.js';
import {readCard,assertImportNew,importPath} from './import.js';
import {executeBatch} from './bulk.js';
import {safePath,readableName} from './address.js';
import {verifyGroup,groupConfirmed} from './group-recovery.js';
const DAV='DAV:',CARD='urn:ietf:params:xml:ns:carddav';
const children=(node,ns,k)=>Array.from(node.children).filter(e=>e.namespaceURI===ns&&e.localName===k);
const prop=(node,ns,k)=>children(node,ns,k)[0];
// A server that does not say what is allowed is asked by trying. One that does is believed, so that nobody fills in a form that can't be saved.
const mayWrite=p=>{const set=prop(p,DAV,"current-user-privilege-set");return !set||children(set,DAV,"privilege").some(x=>["all","write","write-content"].some(k=>prop(x,DAV,k)));};
const successStatus=s=>/^HTTP\/1\.[01] 200(?: [^\r\n]*)?$/.test(s.trim());
const goneStatus=s=>/^HTTP\/1\.[01] 404(?: [^\r\n]*)?$/.test(s.trim());
// "gone" collects contacts that the server no longer has. Without it, such an answer is refused like every other incomplete one.
export function snapshotRows(root,resolvePath,gone=null){
 const seen=new Set();
 return children(root,DAV,"response").flatMap(n=>{
  const hrefs=children(n,DAV,"href"),said=children(n,DAV,"status"),missing=gone&&said.length===1&&goneStatus(said[0].textContent)&&!children(n,DAV,"propstat").length;
  if(hrefs.length!==1||said.length&&!missing)throw Error("Incomplete CardDAV multistatus.");
  const href=resolvePath(hrefs[0].textContent);
  if(seen.has(href))throw Error("Duplicate CardDAV resource response.");
  seen.add(href);
  if(missing){gone.add(href);return [];}
  const successful=children(n,DAV,"propstat").filter(p=>{
   const statuses=children(p,DAV,"status");
   return statuses.length===1&&successStatus(statuses[0].textContent);
  });
  if(successful.length!==1)throw Error("Incomplete or ambiguous CardDAV multistatus.");
  const props=children(successful[0],DAV,"prop");
  if(props.length!==1)throw Error("Incomplete CardDAV multistatus.");
  const keys=new Set();
  for(const field of props[0].children){
   const key=JSON.stringify([field.namespaceURI,field.localName]);
   if(keys.has(key))throw Error("Duplicate CardDAV property.");
   keys.add(key);
  }
  return [{href,p:props[0]}];
 });
}
// A contacts server sends whole contacts, photos included, and can't leave them out. So a list is read in two steps:
// first only the version and the size of every contact, then the contacts that are new or changed, in parts.
// One part stays well below the 16 MiB that the gateway passes on, and its request below 64 KiB. XML adds to both.
export const PART_BYTES=6*1024*1024,PART_REQUEST=48*1024,UNKNOWN_SIZE=1024*1024;
export const VERSIONS='<d:propfind xmlns:d="DAV:"><d:prop><d:resourcetype/><d:getetag/><d:getcontentlength/></d:prop></d:propfind>';
export const these=hrefs=>'<c:addressbook-multiget xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:carddav"><d:prop><d:getetag/><c:address-data/></d:prop>'+hrefs.map(h=>"<d:href>"+escXml(h)+"</d:href>").join("")+'</c:addressbook-multiget>';
export function parts(wanted){
 const all=[];let now=[],bytes=0,request=0;
 for(const {href,size} of wanted){
  const own=escXml(href).length+17;
  if(now.length&&(bytes+size>PART_BYTES||request+own>PART_REQUEST)){all.push(now);now=[];bytes=request=0;}
  now.push(href);bytes+=size;request+=own;
 }
 return now.length?[...all,now]:all;
}
const sizeOf=p=>{const v=prop(p,DAV,"getcontentlength")?.textContent??"";return /^[0-9]{1,10}$/.test(v)?Number(v):UNKNOWN_SIZE;};
const escXml=s=>s.replace(/[&<>"']/g,x=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"}[x]));
export class RevisionConflict extends Error {constructor(){super("Contact changed elsewhere. Refresh before editing.");this.name="RevisionConflict";}}
export function configuredOrigin(value) {
 const m=typeof value==="string"&&/^https:\/\/([A-Za-z0-9.-]{1,253})(?::([0-9]{1,5}))?\/?$/i.exec(value.trim());
 if(!m||!m[1].split(".").every(p=>/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/.test(p))||!/[a-z]/i.test(m[1].split(".").at(-1)))throw Error("Enter the address of your CardDAV server, such as https://carddav.example, without anything after it.");
 const port=m[2]?Number(m[2]):443;
 if(port<1||port>65535)throw Error("Invalid HTTPS port.");
 return "https://"+m[1].toLowerCase()+(port===443?"":":"+port);
}
// People type "contacts.example" more often than the full address. Only a missing scheme is added; http stays refused.
export const typedOrigin=value=>{const v=String(value??"").trim();return configuredOrigin(!v||/^[a-z][a-z0-9+.-]*:\/\//i.test(v)?v:"https://"+v);};
// The web app's own server names the one contacts server it works with, so nobody has to type it. An older one does not: null.
const askServers=async ask=>{const r=await ask("/server.json",{cache:"no-store",credentials:"omit",redirect:"error",signal:AbortSignal.timeout(5000)});return r.ok?r.json():null;};
export async function knownServer(ask=fetch){try{return configuredOrigin((await askServers(ask)).server);}catch{return null;}}
// With two servers, each has its own place. An answer that is not fully understood counts as no answer.
export async function knownPlaces(ask=fetch){
 try{
  const said=await askServers(ask),list=said.places??[{place:"radicale",server:said.server}];
  const places=list.map(({place,server})=>({place,server:configuredOrigin(server)}));
  if(!places.length||places.length>2||places.some(p=>!["radicale","dav"].includes(p.place))||new Set(places.map(p=>p.place)).size!==places.length||new Set(places.map(p=>p.server)).size!==places.length)return null;
  return places;
 }catch{return null;}
}
// The server, or the way to it, is silent. That says nothing about the contacts, so a list that was read before stays.
export class NotAnswering extends Error {constructor(text){super(text);this.name="NotAnswering";}}
// Browsers describe a lost connection in their own technical words. After a change, it may or may not have arrived.
async function reach(change,...request){try{return await fetch(...request);}catch(e){throw new NotAnswering((e?.name==="TimeoutError"?"Contacts took too long to answer.":"Can't reach Contacts.")+(change?" Your change may not be saved. Check your connection, then refresh before you try again.":" Check your connection and try again."));}}
const refused={502:"Contacts can't reach your contacts server right now. Try again in a moment.",503:"Contacts is busy. Try again in a moment.",401:"Sign-in failed. Check credentials.",403:"The server refused this. If you are signing in, check that the server address is the one this web app is set up for."};
// Servers list books in no fixed order. By name, the same book opens first every time.
export const byName=(a,b)=>a.name.localeCompare(b.name,undefined,{sensitivity:"base",numeric:true})||(a.href<b.href?-1:1);
export class Dav {
 constructor(server,user,password){this.read=new Map();this.origin=configuredOrigin(server);if(!/^[A-Za-z0-9_.-]{1,80}$/.test(user)||user==="."||user==="..")throw Error("Unsupported username.");this.root="/"+user+"/";this.auth="Basic "+btoa(String.fromCharCode(...new TextEncoder().encode(user+":"+password)));}
 path(h){return safePath(h,this.origin,this.root);}
 async req(method,path,body,headers={}){const r=await reach(!["PROPFIND","REPORT"].includes(method),"/dav"+this.path(path),{method,headers:{Authorization:this.auth,"X-GC-Contacts":"1",...headers,"X-GC-DAV-Origin":this.origin},body,cache:"no-store",redirect:"error",credentials:"omit",signal:AbortSignal.timeout(30000)});if(r.status===412)throw new RevisionConflict();if([502,503,504].includes(r.status))throw new NotAnswering(refused[r.status]||refused[502]);if(!r.ok)throw Error(refused[r.status]||"CardDAV request failed ("+r.status+").");return r;}
 async xml(method,path,body,depth,gone=null){const r=await this.req(method,path,body,{"Content-Type":"application/xml; charset=utf-8",Depth:depth});if(r.status!==207)throw Error("Expected CardDAV multistatus.");const raw=await r.text();if(/<!\s*(DOCTYPE|ENTITY)/i.test(raw))throw Error("Unsupported XML declaration.");const x=new DOMParser().parseFromString(raw,"application/xml");if(x.querySelector("parsererror")||x.documentElement.namespaceURI!==DAV||x.documentElement.localName!=="multistatus")throw Error("Invalid CardDAV response.");return snapshotRows(x.documentElement,h=>this.path(h),gone);}
 async books(){return (await this.xml("PROPFIND",this.root,'<d:propfind xmlns:d="DAV:"><d:prop><d:resourcetype/><d:displayname/><d:current-user-privilege-set/></d:prop></d:propfind>',"1")).filter(x=>{const t=prop(x.p,DAV,"resourcetype");return t&&prop(t,CARD,"addressbook");}).map(x=>({href:x.href,name:prop(x.p,DAV,"displayname")?.textContent||readableName(x.href),writable:mayWrite(x.p)})).sort(byName);}
 async createBook(name){if(!name.trim()||name.length>120)throw Error("Enter an address book name.");const href=this.root+crypto.randomUUID()+"/";await this.req("MKCOL",href,'<d:mkcol xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:carddav"><d:set><d:prop><d:resourcetype><d:collection/><c:addressbook/></d:resourcetype><d:displayname>'+escXml(name)+'</d:displayname></d:prop></d:set></d:mkcol>',{"Content-Type":"application/xml; charset=utf-8"});return href;}
 // Contacts that were read before and still have the same version are not sent again. They are kept in memory only, and go with the sign-in.
 async list(book){
  for(let attempt=0;attempt<3;attempt++){const cards=await this.readOnce(book);if(cards)return cards;}
  throw Error("This address book keeps changing. Try again in a moment.");
 }
 async readOnce(book){
  const now=new Map();
  for(const x of await this.xml("PROPFIND",book,VERSIONS,"1")){
   if(x.href===book)continue;
   const etag=prop(x.p,DAV,"getetag")?.textContent;
   if(!etag||!x.href.startsWith(book))throw Error("Incomplete or out-of-book contact response.");
   now.set(x.href,{etag,size:sizeOf(x.p)});
  }
  const before=this.read.get(book)??new Map(),held=new Map([...now].filter(([h,v])=>before.get(h)?.etag===v.etag).map(([h])=>[h,before.get(h)]));
  for(const part of parts([...now].filter(([h])=>!held.has(h)).map(([href,v])=>({href,size:v.size})))){
   const asked=new Set(part),gone=new Set();
   for(const x of await this.xml("REPORT",book,these(part),"0",gone)){
    const raw=prop(x.p,CARD,"address-data")?.textContent,etag=prop(x.p,DAV,"getetag")?.textContent;
    if(!raw||!etag||!asked.delete(x.href))throw Error("Incomplete or out-of-book contact response.");
    held.set(x.href,{...parse(raw),href:x.href,etag});
   }
   // Every contact that was asked for has to be answered. One that was deleted in between starts the list again; one that is left out in silence is a fault.
   if([...asked].some(h=>!gone.has(h)))throw Error("Incomplete or out-of-book contact response.");
   if(gone.size){this.read.set(book,held);return null;}
  }
  const cards=new Map([...now.keys()].map(h=>[h,held.get(h)]));
  this.read.set(book,cards);
  return [...cards.values()].map(c=>({...c}));
 }
 async save(book,raw,old){const href=old?.href||book+crypto.randomUUID()+".vcf";if(!href.startsWith(book)||old&&!/^"[^"\r\n]+"$/.test(old.etag))throw Error("Missing safe revision.");await this.req("PUT",href,raw,{"Content-Type":"text/vcard; charset=utf-8",...(old?{"If-Match":old.etag}:{"If-None-Match":"*"})});}
 async importCard(book,card){const validated=readCard(new TextEncoder().encode(card.raw));const fresh=await this.list(book);assertImportNew(validated,fresh);await this.req("PUT",await importPath(book,validated.uid),validated.raw,{"Content-Type":"text/vcard; charset=utf-8","If-None-Match":"*"});}
 async importBatch(book,cards){const existing=await this.list(book);return executeBatch(cards,existing,async card=>this.req("PUT",await importPath(book,card.uid),card.raw,{"Content-Type":"text/vcard; charset=utf-8","If-None-Match":"*"}));}
 async restoreGroup(book,plan){const group=verifyGroup(plan,await this.list(book));await this.req("PUT",await importPath(book,group.uid),group.raw,{"Content-Type":"text/vcard; charset=utf-8","If-None-Match":"*"});if(!groupConfirmed(group,await this.list(book)))throw Error("CardDAV group creation unconfirmed. Refresh before retrying.");}
 async remove(book,old){if(!old.href.startsWith(book)||!/^"[^"\r\n]+"$/.test(old.etag))throw Error("Missing safe revision.");await this.req("DELETE",old.href,undefined,{"If-Match":old.etag});}
}
