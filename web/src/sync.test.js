import test from "node:test";
import assert from "node:assert/strict";
import {Ledger,MemoryVault,LeftHere,HERE} from "./ledger.js";
import {sync} from "./sync.js";
import {NotAnswering,RevisionConflict,Refused} from "./dav.js";
import {values,unfold,makeCard,parse} from "./cards.js";
import {same} from "./merge.js";
const BOOK="/owen/home/",SHARED="/owen/anna~club/";
const card=(uid,name,...l)=>["BEGIN:VCARD","VERSION:3.0","UID:"+uid,"FN:"+name,"N:"+name+";;;;",...l,"END:VCARD",""].join("\r\n");
// A DAV in memory. cut(method, href) may say "before" or "after": the connection breaks before or after the change was made.
class Fake{
 constructor(){this.n=0;this.at=new Map();this.list=[{href:BOOK,name:"Home",writable:true},{href:SHARED,name:"Club",writable:false}];this.cut=()=>null;this.log=[];}
 set(href,raw){this.at.set(href,{raw,etag:'"'+ ++this.n+'"'});}
 async step(m,href){this.log.push(m);const c=this.cut(m,href);if(c==="before")throw new NotAnswering("gone");return c;}
 async books(){await this.step("books");return structuredClone(this.list);}
 async versions(b){await this.step("versions",b);return new Map([...this.at].filter(([h])=>h.startsWith(b)).map(([h,v])=>[h,{etag:v.etag,size:1}]));}
 async *cards(want){for(let i=0;i<want.length;i+=3){await this.step("cards");yield new Map(want.slice(i,i+3).map(w=>[w.href,this.at.has(w.href)?{href:w.href,...this.at.get(w.href)}:null]));}}
 async write(href,raw,etag){const c=await this.step("write",href),old=this.at.get(href);if(etag?old?.etag!==etag:old)throw new RevisionConflict();
  if([...this.at].some(([h,v])=>h!==href&&h.startsWith(BOOK)&&values(v.raw,"UID")[0]===values(raw,"UID")[0]))throw new Refused("twice");this.set(href,raw);if(c==="after")throw new NotAnswering("gone");}
 async remove(href,etag){const c=await this.step("remove",href);if(!this.at.has(href))return;if(this.at.get(href).etag!==etag)throw new RevisionConflict();this.at.delete(href);if(c==="after")throw new NotAnswering("gone");}
}
const device=()=>Ledger.open(new MemoryVault()),names=l=>l.cards().map(c=>c.name).sort(),find=(l,n)=>l.cards().find(c=>c.name===n),server=d=>[...d.at.values()].map(v=>parse(v.raw).name).sort();
const edit=(l,c,change)=>l.save(BOOK,makeCard({...c,...change},c),c),restart=async l=>Ledger.open(l.vault);

test("a first sync brings everybody, and a second one asks for nobody again",async()=>{
 const d=new Fake(),l=await device();for(let i=0;i<8;i++)d.set(BOOK+i+".vcf",card("u"+i,"P"+i));d.set(SHARED+"c.vcf",card("c","Coach"));
 const told=[];await sync(l,d,t=>told.push([t.done,t.all]));assert.equal(l.cards().length,9);assert.deepEqual(told.at(-1),[9,9]);assert.ok(find(l,"Coach").readOnly&&!find(l,"P1").readOnly);
 d.log=[];await sync(l,d);assert.ok(!d.log.includes("cards"));assert.ok(l.meta.last);
});
test("what is made, changed and deleted without a connection arrives later, also after a restart",async()=>{
 const d=new Fake();let l=await device();d.set(BOOK+"a.vcf",card("a","Amara"));d.set(BOOK+"b.vcf",card("b","Ben"));await sync(l,d);
 d.cut=()=>"before";await l.save(BOOK,card("n","New"),null);await edit(l,find(l,"Amara"),{nickname:"Ama"});await l.remove(find(l,"Ben"));
 await assert.rejects(sync(l,d),NotAnswering);assert.deepEqual(names(l),["Amara","New"]);assert.equal(l.waiting().length,3);assert.ok(find(l,"New").waiting);
 l=await restart(l);assert.equal(l.waiting().length,3);d.cut=()=>null;await sync(l,d);assert.deepEqual(server(d),["Amara","New"]);assert.ok(d.at.get(BOOK+"a.vcf").raw.includes("Ama"));assert.equal(l.waiting().length,0);assert.ok(!find(l,"New").waiting);
});
test("an answer that got lost is not done twice and is no conflict",async()=>{
 const d=new Fake(),l=await device();d.set(BOOK+"a.vcf",card("a","Amara"));d.set(BOOK+"b.vcf",card("b","Ben"));await sync(l,d);
 await l.save(BOOK,card("n","New"),null);await edit(l,find(l,"Amara"),{nickname:"Ama"});
 for(const m of ["write","write","remove"]){if(m==="remove")await l.remove(find(l,"Ben"));let once=true;d.cut=x=>x===m&&once?(once=false,"after"):null;await assert.rejects(sync(l,d),NotAnswering);}
 d.cut=()=>null;await sync(l,d);assert.deepEqual(server(d),["Amara","New"]);assert.equal(l.cards().filter(c=>c.clash).length,0);assert.equal(l.waiting().length,0);
});
test("a change made here while an earlier one is on its way is kept and sent as well",async()=>{
 const d=new Fake(),l=await device();d.set(BOOK+"a.vcf",card("a","Amara"));await sync(l,d);await edit(l,find(l,"Amara"),{nickname:"One"});
 const write=d.write.bind(d);let first=true;d.write=async(...x)=>{if(first){first=false;await edit(l,find(l,"Amara"),{nickname:"Two"});}return write(...x);};
 await sync(l,d);assert.ok(d.at.get(BOOK+"a.vcf").raw.includes("Two"));assert.equal(find(l,"Amara").nickname,"Two");assert.equal(l.waiting().length,0);
});
test("DAV may write a contact its own way, and that is no conflict",async()=>{
 const d=new Fake(),l=await device(),set=d.set.bind(d);d.set=(h,raw)=>set(h,raw.replace("N:New;;;;","N:New;;;;\r\nX-SERVER:1"));
 await l.save(BOOK,card("n","New"),null);await sync(l,d);assert.ok(find(l,"New").raw.includes("X-SERVER"));assert.equal(l.waiting().length,0);assert.equal(d.log.filter(x=>x==="write").length,1);
});
test("two devices: what fits is put together, what does not is asked, and nothing is overwritten",async()=>{
 const d=new Fake(),a=await device(),b=await device();d.set(BOOK+"n.vcf",card("n","Nora","TEL;TYPE=CELL:1","TITLE:Teacher"));await sync(a,d);await sync(b,d);
 await edit(a,find(a,"Nora"),{nickname:"Nono"});await edit(b,find(b,"Nora"),{org:"School"});await sync(a,d);await sync(b,d);await sync(a,d);
 for(const l of [a,b])assert.deepEqual([find(l,"Nora").nickname,find(l,"Nora").org],["Nono","School"]);
 await edit(a,find(a,"Nora"),{title:"Coach"});await edit(b,find(b,"Nora"),{title:"Head coach",note:"Kept"});await sync(a,d);await sync(b,d);
 const c=find(b,"Nora");assert.ok(c.clash&&c.waiting);assert.equal(c.title,"Head coach");assert.ok(d.at.get(BOOK+"n.vcf").raw.includes("Coach")&&!d.at.get(BOOK+"n.vcf").raw.includes("Head"));
 assert.deepEqual(b.choices(c.href).open.map(o=>[o.label,o.mine,o.theirs]),[["Job title","Head coach","Coach"]]);
 await sync(b,d);assert.ok(find(b,"Nora").clash,"it waits for the person");await assert.rejects(b.choose(c.href,{}),/Choose one/);
 await b.choose(c.href,{TITLE:"mine"});await sync(b,d);await sync(a,d);for(const l of [a,b])assert.deepEqual([find(l,"Nora").title,find(l,"Nora").note],["Head coach","Kept"]);
});
test("both versions can stay as two people",async()=>{
 const d=new Fake(),a=await device(),b=await device();d.set(BOOK+"n.vcf",card("n","Nora","TITLE:x"));await sync(a,d);await sync(b,d);
 await edit(a,find(a,"Nora"),{title:"One"});await edit(b,find(b,"Nora"),{title:"Two"});await sync(a,d);await sync(b,d);await b.keepBoth(find(b,"Nora").href);await sync(b,d);
 assert.deepEqual([...d.at.values()].map(v=>parse(v.raw).title).sort(),["One","Two"]);assert.equal(new Set([...d.at.values()].map(v=>parse(v.raw).uid)).size,2);
});
test("deleted there and changed here: the change wins. Deleted here and changed there: the contact stays",async()=>{
 const d=new Fake(),l=await device();d.set(BOOK+"a.vcf",card("a","Amara"));d.set(BOOK+"b.vcf",card("b","Ben"));d.set(BOOK+"c.vcf",card("c","Cleo"));await sync(l,d);
 d.at.delete(BOOK+"a.vcf");d.at.delete(BOOK+"c.vcf");await edit(l,find(l,"Amara"),{nickname:"Ama"});await l.remove(find(l,"Ben"));d.set(BOOK+"b.vcf",card("b","Ben","NOTE:new"));
 await sync(l,d);assert.deepEqual(server(d),["Amara","Ben"]);assert.deepEqual(names(l),["Amara","Ben"]);assert.equal(find(l,"Ben").note,"new");
});
test("an editor that was open while a newer version arrived loses neither change",async()=>{
 const d=new Fake(),l=await device();d.set(BOOK+"n.vcf",card("n","Nora","TITLE:x"));await sync(l,d);const open=find(l,"Nora");
 d.set(BOOK+"n.vcf",card("n","Nora","TITLE:x","NOTE:there"));await sync(l,d);await edit(l,open,{nickname:"Nono"});assert.deepEqual([find(l,"Nora").note,find(l,"Nora").nickname],["there","Nono"]);
 const again=find(l,"Nora");await sync(l,d);d.set(BOOK+"n.vcf",makeCard({...again,title:"There"},again));await sync(l,d);const r=await edit(l,again,{title:"Here"});assert.deepEqual(r.open.map(o=>o.label),["Job title"]);assert.equal(find(l,"Nora").title,"There");
 await l.save(BOOK,makeCard({...again,title:"Here"},again),again,{TITLE:"mine"});await sync(l,d);assert.ok(d.at.get(BOOK+"n.vcf").raw.includes("TITLE:Here"));
});
test("a refusal is told once, does not stop the others, and ends with the next change",async()=>{
 const d=new Fake(),l=await device();d.set(BOOK+"a.vcf",card("a","Amara"));await sync(l,d);await l.save(BOOK,card("big","Big"),null);await l.save(BOOK,card("ok","Ok"),null);
 const write=d.write.bind(d);d.write=async(h,raw,e)=>{if(raw.includes("FN:Big")&&!raw.includes("NICKNAME"))throw new Refused("too large");return write(h,raw,e);};
 await sync(l,d);assert.deepEqual(server(d),["Amara","Ok"]);assert.equal(find(l,"Big").refused,"too large");const n=d.log.filter(x=>x==="write").length;await sync(l,d);assert.equal(d.log.filter(x=>x==="write").length,n);
 await edit(l,find(l,"Big"),{nickname:"small"});await sync(l,d);assert.deepEqual(server(d),["Amara","Big","Ok"]);
});
test("an address book that is suddenly empty deletes nobody here",async()=>{
 const d=new Fake(),l=await device();for(let i=0;i<6;i++)d.set(BOOK+i+".vcf",card("u"+i,"P"+i));await sync(l,d);
 const all=d.at;d.at=new Map();await assert.rejects(sync(l,d),/all gone/);assert.equal(l.cards().length,6);d.at=all;const books=d.list;d.list=[];await assert.rejects(sync(l,d),/all gone/);d.list=books;await sync(l,d);assert.equal(l.cards().length,6);
 d.at.delete(BOOK+"1.vcf");await sync(l,d);assert.equal(l.cards().length,5);
});
test("a shared address book that is taken away leaves the device",async()=>{const d=new Fake(),l=await device();d.set(BOOK+"a.vcf",card("a","Amara"));d.set(SHARED+"c.vcf",card("c","Coach"));await sync(l,d);d.list.pop();await sync(l,d);assert.deepEqual(names(l),["Amara"]);});
test("contacts from before the account go along, and one that is there already is put together",async()=>{
 const d=new Fake(),l=await device();await l.note({account:{kind:"here"},books:[{href:HERE,name:"On this device",writable:true}]});
 await l.save(HERE,card("x","Xena"),null);await l.saveAll([{book:HERE,raw:card("i","Iris","NOTE:here"),old:null,file:"import-i.vcf"}]);d.set(BOOK+"import-i.vcf",card("i","Iris","TEL:1"));
 d.set(BOOK+"y.vcf",card("y","Yuri","TITLE:There"));await l.save(HERE,card("y","Yuri","TITLE:Here"),null);d.cut=m=>m==="cards"?"before":null;await assert.rejects(sync(l,d),NotAnswering);assert.equal(l.cards().length,3);d.cut=()=>null;
 await sync(l,d);assert.deepEqual(server(d),["Iris","Xena","Yuri"]);assert.deepEqual(l.choices(find(l,"Yuri").href).open.map(o=>[o.mine,o.theirs]),[["Here","There"]]);assert.deepEqual([find(l,"Iris").note,find(l,"Iris").phone],["here",["1"]]);assert.ok(l.cards().every(c=>c.href.startsWith(BOOK)));
});
test("the same person twice in one address book is refused here already, and signing out leaves nothing",async()=>{
 const l=await device();await l.save(BOOK,card("x","Xena"),null);await assert.rejects(l.save(BOOK,card("x","Other"),null),/already in/);await l.remove(find(l,"Xena"));assert.equal(l.map.size,0);
 await l.save(BOOK,card("x","Xena"),null);await l.wipe();assert.equal((await restart(l)).map.size,0);assert.equal(l.account,null);
});
test("a full storage changes nothing on the screen",async()=>{const l=await device();await l.save(BOOK,card("x","Xena"),null);l.vault.write=async()=>{throw Error("full")};await assert.rejects(edit(l,find(l,"Xena"),{nickname:"no"}),/full/);assert.equal(find(l,"Xena").nickname,"");});

test("three devices, random work and a bad connection: in the end all have the same, and nothing is lost or doubled",async()=>{
 let seed=11;const rnd=n=>{seed=seed*1103515245+12345&0x7fffffff;return(seed>>8)%n;};
 for(let run=0;run<60;run++){
  const d=new Fake(),all=[await device(),await device(),await device()],added=new Set(),removed=new Set();let n=0;
  for(const l of all)await sync(l,d);
  for(let step=0;step<70;step++){
   const i=rnd(3),l=all[i],mine=l.cards().filter(c=>!c.clash),c=mine[rnd(mine.length||1)];
   switch(rnd(6)){
   case 0:await l.save(BOOK,card("p"+ ++n,"Person "+n),null);added.add("p"+n);break;
   case 1:case 2:if(c){const tag="t"+step;await edit(l,c,{websites:[...c.websites,"https://"+tag+".example"]});}break;
   case 3:if(c&&!rnd(3)){await l.remove(c);removed.add(c.uid);}break;
   case 4:if(c)await edit(l,c,{title:"Title "+step});break;
   default:d.cut=()=>rnd(9)?null:rnd(2)?"before":"after";try{await sync(l,d);}catch(e){if(!(e instanceof NotAnswering)&&!/keep changing/.test(e.message))throw e;}d.cut=()=>null;if(!rnd(4))all[i]=await restart(l);
   }
  }
  for(let i=0;i<4;i++)for(const l of all){await sync(l,d);for(const c of l.cards())if(c.clash)await l.choose(c.href,Object.fromEntries(l.choices(c.href).open.map(o=>[o.id,rnd(2)?"mine":"theirs"])));}
  for(const l of all)await sync(l,d);
  const truth=new Map([...d.at].map(([h,v])=>[h,v.raw]));
  for(const l of all){assert.equal(l.waiting().length,0);assert.equal(l.map.size,truth.size,"run "+run);for(const c of l.cards())assert.ok(same(c.raw,truth.get(c.href)));}
  const uids=[...truth.values()].map(r=>values(r,"UID")[0]);assert.equal(new Set(uids).size,uids.length);for(const u of added)if(!removed.has(u))assert.ok(uids.includes(u),"lost "+u);
 }
});
test("every website that somebody added is still there, when nobody deletes",async()=>{
 let seed=5;const rnd=n=>{seed=seed*1103515245+12345&0x7fffffff;return(seed>>8)%n;};
 for(let run=0;run<40;run++){const d=new Fake(),all=[await device(),await device()],put=[];d.set(BOOK+"n.vcf",card("n","Nora"));for(const l of all)await sync(l,d);
  for(let s=0;s<30;s++){const l=all[rnd(2)];if(rnd(3)){const c=find(l,"Nora"),u="https://s"+s+".example";put.push(u);await edit(l,c,{websites:[...c.websites,u]});}else{d.cut=()=>rnd(6)?null:rnd(2)?"before":"after";try{await sync(l,d);}catch(e){if(!(e instanceof NotAnswering))throw e;}d.cut=()=>null;}}
  for(let i=0;i<3;i++)for(const l of all)await sync(l,d);assert.deepEqual(parse(d.at.get(BOOK+"n.vcf").raw).websites.sort(),put.sort());assert.equal(unfold(d.at.get(BOOK+"n.vcf").raw).filter(x=>x.startsWith("UID")).length,1);}
});
test("two tabs on one device never write over each other",async()=>{
 const d=new Fake(),a=await device();d.set(BOOK+"n.vcf",card("n","Nora"));await sync(a,d);const b=await restart(a);
 await edit(a,find(a,"Nora"),{nickname:"Nono"});await edit(b,find(b,"Nora"),{title:"Coach"});await a.save(BOOK,card("x","Xena"),null);
 const c=await restart(a);assert.deepEqual([find(c,"Nora").nickname,find(c,"Nora").title,names(c)],["Nono","Coach",["Nora","Xena"]]);await sync(b,d);assert.deepEqual(server(d),["Nora","Xena"]);
});
test("signing out in one tab stops the work of the other one",async()=>{
 const d=new Fake(),a=await device();await a.note({account:{kind:"dav",id:"1"}});for(let i=0;i<9;i++)d.set(BOOK+i+".vcf",card("u"+i,"P"+i));const b=await restart(a);
 let n=0;d.cut=()=>{if(++n===4)a.wipe();return null;};await assert.rejects(sync(b,d),LeftHere);assert.equal((await restart(a)).map.size,0);assert.equal(b.account,null);
});
test("changes made at the same time all arrive",async()=>{const l=await device();await Promise.all(Array.from({length:20},(_,i)=>l.save(BOOK,card("u"+i,"P"+i),null)));assert.equal((await restart(l)).map.size,20);const p=find(l,"P1");await Promise.all([edit(l,p,{title:"T"}),edit(l,p,{org:"O"}),edit(l,p,{nickname:"N"})]);assert.deepEqual([find(l,"P1").title,find(l,"P1").org,find(l,"P1").nickname],["T","O","N"]);});
