import {parse} from './cards.js';
import {safePath,readableName} from './address.js';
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
export class RevisionConflict extends Error {constructor(){super("The contact changed in DAV.");this.name="RevisionConflict";}}
// The password is wrong or was withdrawn. Nothing on this device is lost by that.
export class SignedOut extends Error {constructor(){super("GoreeCloud DAV did not accept the sign-in. Check your username and device password.");this.name="SignedOut";}}
// DAV understood and said no. Asking again would not help, so it is not repeated by itself.
export class Refused extends Error {constructor(text){super(text);this.name="Refused";}}
class Gone extends Error {}
export function configuredOrigin(value) {
 const m=typeof value==="string"&&/^https:\/\/([A-Za-z0-9.-]{1,253})(?::([0-9]{1,5}))?\/?$/i.exec(value.trim());
 if(!m||!m[1].split(".").every(p=>/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/.test(p))||!/[a-z]/i.test(m[1].split(".").at(-1)))throw Error("Enter the address of your GoreeCloud DAV, such as https://dav.example, without anything after it.");
 const port=m[2]?Number(m[2]):443;
 if(port<1||port>65535)throw Error("Invalid HTTPS port.");
 return "https://"+m[1].toLowerCase()+(port===443?"":":"+port);
}
// People type "contacts.example" more often than the full address. Only a missing scheme is added; http stays refused.
export const typedOrigin=value=>{const v=String(value??"").trim();return configuredOrigin(!v||/^[a-z][a-z0-9+.-]*:\/\//i.test(v)?v:"https://"+v);};
// The web app's own server names the one contacts server it works with, so nobody has to type it. null when it does not say, undefined when it can't be asked.
export async function knownServer(ask=fetch){let r;try{r=await ask("/server.json",{cache:"no-store",credentials:"omit",redirect:"error",signal:AbortSignal.timeout(5000)});}catch{return undefined;}try{return r.ok?configuredOrigin((await r.json()).server):null;}catch{return null;}}
// The server, or the way to it, is silent. That says nothing about the contacts, so a list that was read before stays.
export class NotAnswering extends Error {constructor(text){super(text);this.name="NotAnswering";}}
// Browsers describe a lost connection in their own technical words.
// lost: not even the way to the gateway works, so it is the connection and not DAV.
async function reach(...request){try{return await fetch(...request);}catch(e){const late=e?.name==="TimeoutError";throw Object.assign(new NotAnswering((late?"Contacts took too long to answer.":"Can't reach Contacts.")+" Check your connection."),{lost:!late});}}
const refused={502:"Contacts can't reach GoreeCloud DAV right now. Try again in a moment.",503:"Contacts is busy. Try again in a moment.",403:"GoreeCloud DAV does not allow this. If you are signing in, check that the address is the one this web app is set up for.",409:"GoreeCloud DAV already has this contact under another name.",413:"This contact is too large for GoreeCloud DAV. A smaller photo helps.",507:"Your space at GoreeCloud DAV is full."};
// Servers list books in no fixed order. By name, the same book opens first every time.
export const byName=(a,b)=>a.name.localeCompare(b.name,undefined,{sensitivity:"base",numeric:true})||(a.href<b.href?-1:1);
export class Dav {
 constructor(server,user,password){this.origin=configuredOrigin(server);if(!/^[A-Za-z0-9_.-]{1,80}$/.test(user)||user==="."||user==="..")throw Error("Unsupported username.");this.root="/"+user+"/";this.cut=new AbortController();this.auth="Basic "+btoa(String.fromCharCode(...new TextEncoder().encode(user+":"+password)));}
 // Gives up what is under way, so that it can be asked again.
 again(){this.cut.abort();this.cut=new AbortController();}
 path(h){return safePath(h,this.origin,this.root);}
 async req(method,path,body,headers={}){const r=await reach("/dav"+this.path(path),{method,headers:{Authorization:this.auth,"X-GC-Contacts":"1",...headers,"X-GC-DAV-Origin":this.origin},body,cache:"no-store",redirect:"error",credentials:"omit",signal:AbortSignal.any([AbortSignal.timeout(30000),this.cut.signal])});if(r.status===412)throw new RevisionConflict();if([502,503,504].includes(r.status))throw new NotAnswering(refused[r.status]||refused[502]);if(r.status===401)throw new SignedOut();if(r.status===404&&method==="DELETE")throw new Gone();if(!r.ok)throw [400,403,404,405,409,413,415,507].includes(r.status)?new Refused(refused[r.status]||"GoreeCloud DAV refused this ("+r.status+")."):new NotAnswering("GoreeCloud DAV could not do this ("+r.status+").");return r;}
 async xml(method,path,body,depth,gone=null){const r=await this.req(method,path,body,{"Content-Type":"application/xml; charset=utf-8",Depth:depth});if(r.status!==207)throw Error("Expected CardDAV multistatus.");const raw=await r.text();if(/<!\s*(DOCTYPE|ENTITY)/i.test(raw))throw Error("Unsupported XML declaration.");const x=new DOMParser().parseFromString(raw,"application/xml");if(x.querySelector("parsererror")||x.documentElement.namespaceURI!==DAV||x.documentElement.localName!=="multistatus")throw Error("Invalid CardDAV response.");return snapshotRows(x.documentElement,h=>this.path(h),gone);}
 async books(){return (await this.xml("PROPFIND",this.root,'<d:propfind xmlns:d="DAV:"><d:prop><d:resourcetype/><d:displayname/><d:current-user-privilege-set/></d:prop></d:propfind>',"1")).filter(x=>{const t=prop(x.p,DAV,"resourcetype");return t&&prop(t,CARD,"addressbook");}).map(x=>({href:x.href,name:prop(x.p,DAV,"displayname")?.textContent||readableName(x.href),writable:mayWrite(x.p)})).sort(byName);}
 // The version and the size of every contact in one address book.
 async versions(book){
  const now=new Map();
  for(const x of await this.xml("PROPFIND",book,VERSIONS,"1")){
   if(x.href===book)continue;
   const etag=prop(x.p,DAV,"getetag")?.textContent;
   if(!etag||!x.href.startsWith(book))throw Error("Incomplete or out-of-book contact response.");
   now.set(x.href,{etag,size:sizeOf(x.p)});
  }
  return now;
 }
 // The contacts themselves, part by part. Each part is a map of address to {href, raw, etag}, or to null for one that was deleted in between.
 // One that is left out in silence is a fault and never counts as deleted.
 async *cards(wanted){
  const books=new Map();for(const w of wanted){const b=w.href.slice(0,w.href.lastIndexOf("/")+1);books.set(b,[...(books.get(b)||[]),w]);}
  for(const [book,list] of books)for(const part of parts(list)){
   const asked=new Set(part),gone=new Set(),found=new Map();
   for(const x of await this.xml("REPORT",book,these(part),"0",gone)){
    const raw=prop(x.p,CARD,"address-data")?.textContent,etag=prop(x.p,DAV,"getetag")?.textContent;
    if(!raw||!etag||!asked.delete(x.href))throw Error("Incomplete or out-of-book contact response.");
    parse(raw);found.set(x.href,{href:x.href,raw,etag});
   }
   for(const h of asked){if(!gone.has(h))throw Error("Incomplete or out-of-book contact response.");found.set(h,null);}
   yield found;
  }
 }
 // Without a version the contact must be new to DAV. With one, DAV refuses when it has another.
 async write(href,raw,etag){if(etag!==null&&!/^"[^"\r\n]+"$/.test(etag))throw Error("Missing safe revision.");await this.req("PUT",href,raw,{"Content-Type":"text/vcard; charset=utf-8",...(etag?{"If-Match":etag}:{"If-None-Match":"*"})});}
 async remove(href,etag){if(!/^"[^"\r\n]+"$/.test(etag))throw Error("Missing safe revision.");try{await this.req("DELETE",href,undefined,{"If-Match":etag});}catch(e){if(!(e instanceof Gone))throw e;}}
}
