import test from 'node:test';
import assert from 'node:assert/strict';
import {Dav,snapshotRows,parts,these,PART_BYTES} from './dav.js';
const D="DAV:", C="urn:ietf:params:xml:ns:carddav";
const el=(localName,children=[],textContent="",namespaceURI=D)=>({localName,children,textContent,namespaceURI});
const status=s=>el("status",[],s);
const props=(fields=[el("getetag",[],'"a"'),el("address-data",[],"synthetic",C)],s="HTTP/1.1 200 OK")=>el("propstat",[el("prop",fields),status(s)]);
const row=(href,...parts)=>el("response",[el("href",[],href),...(parts.length?parts:[props()])]);
const root=(...rows)=>el("multistatus",rows);
const parse=r=>snapshotRows(r,h=>new Dav("https://fixture.example","fixture","synthetic").path(h));
test("unique rows and valid empty snapshot",()=>{
 assert.deepEqual(parse(root()).length,0);
 assert.equal(parse(root(row("/fixture/book/a.vcf"),row("/fixture/book/b.vcf"))).length,2);
});
test("duplicate canonical href and response-level failure fail closed",()=>{
 assert.throws(()=>parse(root(row("/fixture/book/a.vcf"),row("https://fixture.example/fixture/book/a.vcf"))),/Duplicate/);
 assert.throws(()=>parse(root(row("/fixture/book/a.vcf",props(),status("HTTP/1.1 403 Forbidden")))));
});
test("malformed status, multiple success blocks and duplicate properties fail closed",()=>{
 assert.throws(()=>parse(root(row("/fixture/book/a.vcf",props(undefined,"HTTP/1.1 500 Error 200")))));
 assert.throws(()=>parse(root(row("/fixture/book/a.vcf",props(),props()))));
 assert.throws(()=>parse(root(row("/fixture/book/a.vcf",props([el("getetag"),el("getetag")])))));
});
test("a contact that is gone is named only when it was asked about, and only for a plain 404",()=>{
 const missing=(s="HTTP/1.1 404 Not Found")=>el("response",[el("href",[],"/fixture/book/a.vcf"),status(s)]),read=(r,gone)=>snapshotRows(r,h=>h,gone);
 const gone=new Set();assert.deepEqual(read(root(missing(),row("/fixture/book/b.vcf")),gone).map(r=>r.href),["/fixture/book/b.vcf"]);assert.deepEqual([...gone],["/fixture/book/a.vcf"]);
 assert.throws(()=>read(root(missing())),/Incomplete/);assert.throws(()=>read(root(missing("HTTP/1.1 403 Forbidden")),new Set()),/Incomplete/);
 assert.throws(()=>read(root(row("/fixture/book/a.vcf",props(),status("HTTP/1.1 404 Not Found"))),new Set()),/Incomplete/);
});
test("a list is asked for in parts that fit through the gateway",()=>{
 const people=n=>Array.from({length:n},(_,i)=>({href:"/fixture/book/"+i+".vcf",size:700*1024}));
 const all=parts(people(100));assert.deepEqual(all.flat(),people(100).map(p=>p.href));assert.ok(all.every(p=>p.length*700*1024<=PART_BYTES));
 assert.deepEqual(parts([]),[]);assert.deepEqual(parts([{href:"/a",size:PART_BYTES*2},{href:"/b",size:1}]),[["/a"],["/b"]]);
 const long=parts(Array.from({length:900},(_,i)=>({href:"/fixture/book/"+"%20".repeat(80)+i,size:1})));assert.ok(long.length>1&&long.every(p=>these(p).length<64*1024));
});
// A pretend server behind the two questions that reading a list asks.
function pretend(){
 const d=new Dav("https://fixture.example","fixture","synthetic"),book="/fixture/book/",cards=new Map(),asked=[];
 const s={d,book,cards,asked,between:()=>{},silent:null,put:(n,tag,name="Ann")=>cards.set(book+n+".vcf",{tag:'"'+tag+'"',raw:"BEGIN:VCARD\r\nVERSION:3.0\r\nUID:"+n+"\r\nFN:"+name+"\r\nEND:VCARD\r\n"})};
 d.xml=async(method,path,body,depth,gone)=>{
  if(method==="PROPFIND"){const rows=[...cards].map(([h,c])=>row(h,props([el("getetag",[],c.tag),el("getcontentlength",[],String(c.raw.length))])));const r=snapshotRows(root(row(book,props([])),...rows),h=>h);s.between();return r;}
  const hrefs=[...body.matchAll(/<d:href>([^<]+)/g)].map(m=>m[1]);asked.push(hrefs.map(h=>h.slice(book.length,-4)));
  return snapshotRows(root(...hrefs.filter(h=>h!==s.silent).map(h=>cards.has(h)?row(h,props([el("getetag",[],cards.get(h).tag),el("address-data",[],cards.get(h).raw,C)])):el("response",[el("href",[],h),status("HTTP/1.1 404 Not Found")]))),h=>h,gone);
 };
 return s;
}
const read=async(s,want)=>{const all=new Map();for await(const part of s.d.cards(want))for(const [h,c] of part)all.set(h.slice(s.book.length,-4),c);return all;};
test("first only the versions, then the contacts that are asked for",async()=>{
 const s=pretend();s.put("a",1);s.put("b",2);const v=await s.d.versions(s.book);assert.deepEqual([...v].map(([h,x])=>[h,x.etag]),[[s.book+"a.vcf",'"1"'],[s.book+"b.vcf",'"2"']]);assert.deepEqual(s.asked,[]);
 const got=await read(s,[{href:s.book+"b.vcf",size:9}]);assert.deepEqual([...got.keys()],["b"]);assert.equal(got.get("b").etag,'"2"');assert.deepEqual(s.asked,[["b"]]);
});
test("one that is deleted in between is named as gone, and one left out in silence is a fault",async()=>{
 const s=pretend();s.put("a",1);s.put("b",1);const want=[...await s.d.versions(s.book)].map(([href,x])=>({href,...x}));s.cards.delete(s.book+"a.vcf");
 const got=await read(s,want);assert.equal(got.get("a"),null);assert.equal(got.get("b").etag,'"1"');
 const t=pretend();t.put("a",1);t.put("b",1);t.silent=t.book+"b.vcf";await assert.rejects(read(t,want),/Incomplete/);
});
