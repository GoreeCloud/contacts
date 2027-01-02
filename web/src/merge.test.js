import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {merge,same,asNew} from "./merge.js";
import {FILE,answer,lock,unlock} from "./merge-cases.mjs";
import {unfold,values,parse} from "./cards.js";
const card=(...l)=>["BEGIN:VCARD","VERSION:3.0","UID:nora",...l,"END:VCARD",""].join("\r\n");
const has=(raw,l)=>unfold(raw).includes(l),P="FN:Nora Field",N="N:Field;Nora;;;";
const A="TEL;TYPE=CELL:(312) 555-0142",B="TEL;TYPE=WORK:(312) 555-0157",C="TEL;TYPE=HOME:(312) 555-0199",A2="TEL;TYPE=CELL:(312) 555-0100",A3="TEL;TYPE=CELL:(312) 555-0111";
test("two spellings of the same contact are the same, and a changed value is not",()=>{
 assert.ok(same(card(P,"tel;type=pref,cell:1","EMAIL;TYPE=HOME:a@example.com"),card(P,"EMAIL;type=home:a@example.com","TEL;TYPE=CELL;TYPE=PREF:1")));
 assert.ok(same(card(P,"REV:1"),card(P,"REV:2")));
 assert.ok(!same(card(P,A),card(P,A2)));assert.ok(!same(card(P,A,A),card(P,A)));assert.ok(!same(card(P),card(P).replace("UID:nora","UID:x")));
 assert.ok(!same(card(P,'NOTE:a:b'),card(P,'NOTE:a:B')));
});
test("changes of different details are put together",()=>{
 const base=card(P,N,A,"TITLE:Teacher"),m=merge(base,card(P,N,A,"TITLE:Teacher","NICKNAME:Nono"),card(P,N,A,B,"BDAY:1980-03-08"));
 assert.deepEqual(m.open,[]);for(const l of ["NICKNAME:Nono",B,"BDAY:1980-03-08",A])assert.ok(has(m.raw,l),l);assert.ok(!m.raw.includes("TITLE"));assert.deepEqual(m.also,["Phone","Birthday","Job title"]);
});
test("both may add a number, and what one side removed stays removed",()=>{
 const m=merge(card(P,A,B),card(P,A,B,C),card(P,A));assert.deepEqual(values(m.raw,"TEL").sort(),["(312) 555-0142","(312) 555-0199"]);
 const twice=merge(card(P,A),card(P,A,B),card(P,A,B));assert.equal(values(twice.raw,"TEL").length,2);
});
test("the same number changed on both sides is asked, and a number that was only added is never lost",()=>{
 const base=card(P,A),mine=card(P,A2,B),theirs=card(P,A3,C),m=merge(base,mine,theirs);
 assert.equal(m.raw,null);assert.deepEqual(m.open,[{id:"TEL:0",label:"Mobile phone",mine:"(312) 555-0100",theirs:"(312) 555-0111"}]);
 assert.deepEqual(values(merge(base,mine,theirs,{"TEL:0":"mine"}).raw,"TEL").sort(),["(312) 555-0100","(312) 555-0157","(312) 555-0199"]);
 assert.deepEqual(values(merge(base,mine,theirs,{"TEL:0":"theirs"}).raw,"TEL").sort(),["(312) 555-0111","(312) 555-0157","(312) 555-0199"]);
});
test("two numbers changed on both sides are two questions, each with its own type",()=>{
 const m=merge(card(P,A,B),card(P,A2,"TEL;TYPE=WORK:1"),card(P,"TEL;TYPE=WORK:2",A3));
 assert.deepEqual(m.open.map(o=>[o.label,o.mine,o.theirs]),[["Mobile phone","(312) 555-0100","(312) 555-0111"],["Work phone","1","2"]]);
});
test("a detail that exists once is asked, and one removed here but changed there as well",()=>{
 const base=card(P,"TITLE:Teacher","NOTE:old");
 assert.deepEqual(merge(base,card(P,"TITLE:Coach","NOTE:old"),card(P,"TITLE:Head coach","NOTE:old")).open,[{id:"TITLE",label:"Job title",mine:"Coach",theirs:"Head coach"}]);
 assert.deepEqual(merge(base,card(P,"TITLE:Teacher"),card(P,"TITLE:Teacher","NOTE:new")).open,[{id:"NOTE",label:"Note",mine:"Removed",theirs:"new"}]);
 assert.ok(has(merge(base,card(P,"TITLE:Same","NOTE:old"),card(P,"TITLE:Same","NOTE:old")).raw,"TITLE:Same"));
});
test("a name is one question, although it stands in two lines",()=>{
 const base=card(P,N),mine=card("FN:Nora Hill","N:Hill;Nora;;;"),theirs=card("FN:Nora Banks","N:Banks;Nora;;;");
 for(const [x,y] of [[mine,theirs],[card("N:Hill;Nora;;;","FN:Nora Hill"),theirs]])assert.deepEqual(merge(base,x,y).open,[{id:"N",label:"Name",mine:"Nora Hill",theirs:"Nora Banks"}]);
 const r=merge(base,mine,theirs,{N:"mine"}).raw;assert.ok(has(r,"FN:Nora Hill")&&has(r,"N:Hill;Nora;;;")&&!r.includes("Banks"));
});
test("without a common past, only what really differs is asked",()=>{
 const m=merge("",card(P,N,A,"TITLE:Coach"),card(P,N,B,"TITLE:Head coach"));assert.deepEqual(m.open.map(o=>o.id),["TITLE"]);
 assert.deepEqual(values(merge("",card(P,N,A),card(P,N,B)).raw,"TEL").sort(),["(312) 555-0142","(312) 555-0157"]);
});
test("own labels of two apps do not get mixed up",()=>{
 const base=card(P),mine=card(P,"item1.TEL:1","item1.X-ABLabel:Boat"),theirs=card(P,"item1.URL:https://example.com","item1.X-ABLabel:Shop"),r=merge(base,mine,theirs).raw;
 const boat=unfold(r).find(l=>l.endsWith("X-ABLabel:Boat")).split(".")[0];assert.ok(has(r,boat+".TEL:1"));assert.notEqual(boat,"item1");assert.ok(has(r,"item1.X-ABLabel:Shop"));
});
test("flags, lines of other apps and the members of a group are put together",()=>{
 const m=merge(card(P,"X-A:1"),card(P,"X-A:1","X-GOREECLOUD-FAVORITE:TRUE"),card(P,"X-A:1","X-B:2")).raw;assert.ok(has(m,"X-GOREECLOUD-FAVORITE:TRUE")&&has(m,"X-A:1")&&has(m,"X-B:2"));
 const g=x=>"X-ADDRESSBOOKSERVER-MEMBER:urn:uuid:"+x,r=merge(card("FN:F",g("a"),g("b")),card("FN:F",g("a"),g("b"),g("c")),card("FN:F",g("b"),g("d"))).raw;assert.deepEqual(parse(r).members.sort(),["b","c","d"]);
});
test("random changes: nothing that one side added is lost, and the order of the sides does not matter",()=>{
 let seed=7;const rnd=n=>{seed=seed*1103515245+12345&0x7fffffff;return seed%n;};
 const pool=["TEL;TYPE=CELL:1","TEL;TYPE=WORK:2","TEL;TYPE=HOME:3","TEL:4","EMAIL;TYPE=HOME:a@x","EMAIL:b@x","X-C:1","X-C:2","CATEGORIES:F","URL:https://a.example"];
 for(let n=0;n<3000;n++){
  const pick=()=>pool.filter(()=>rnd(2)),b=pick(),edit=()=>{const l=b.filter(()=>rnd(4));for(const x of pool)if(!b.includes(x)&&!rnd(4))l.push(x);return l;},x=edit(),y=edit();
  const m=merge(card(P,...b),card(P,...x),card(P,...y)),o=merge(card(P,...b),card(P,...y),card(P,...x));assert.equal(m.open.length,o.open.length);
  const all=m.raw?[m.raw]:["mine","theirs"].map(w=>merge(card(P,...b),card(P,...x),card(P,...y),Object.fromEntries(m.open.map(q=>[q.id,w]))).raw);
  for(const r of all){const got=unfold(r);for(const l of b)if(x.includes(l)&&y.includes(l))assert.ok(got.includes(l),"kept "+l);for(const l of b)if(!x.includes(l)||!y.includes(l))assert.ok(!got.includes(l),"removed "+l);assert.equal(new Set(got).size,got.length);}
  if(m.raw){assert.ok(same(m.raw,o.raw));for(const l of [...x,...y])if(!b.includes(l))assert.ok(unfold(m.raw).includes(l),"added "+l);}
 }
});
test("a second person has everything except the identifier",()=>{const r=asNew(card(P,A));assert.notEqual(values(r,"UID")[0],"nora");assert.ok(has(r,A));});
// The build of the container has only the web app, so there the file is missing.
test("the Android app is held to the same answers",{skip:!fs.existsSync(FILE)},()=>{const all=fs.readFileSync(FILE,"utf8").split("\n").filter(Boolean);assert.ok(all.length>100);
 for(const line of all){const [b,m,t,take,...want]=unlock(line);assert.deepEqual(answer(b,m,t,Object.fromEntries(take?take.split("\n").map(l=>l.split("\t")):[])),want);}});
