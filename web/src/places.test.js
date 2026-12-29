import test from "node:test";
import assert from "node:assert/strict";
import {parse,makeCard,labeledRows,values} from "./cards.js";
import {people,inPlace,placeLabel,differences,onlyIn,settle,carryOver,suggestions,linkedRaw,unlinkedRaw,apartRaw,linkId,copyRaw,arrived,cardId,listing,duplicateCount,personFacts,personGroups} from "./places.js";
const ID="0f8fad5b-d9cb-469f-a165-70867728950e",OTHER="7c9e6679-7425-40de-944b-e07fc1f90ae7";
const card=(place,uid,lines,more={})=>{const raw=["BEGIN:VCARD","VERSION:3.0","UID:"+uid,...lines,"END:VCARD"].join("\r\n")+"\r\n";return {...parse(raw),place,href:"/owen/"+(place==="dav"?"home":"family")+"/"+uid+".vcf",etag:'"1"',...more};};
const again=(old,raw)=>({...parse(raw),place:old.place,href:old.href,etag:'"2"'});
const nora=(extra=[],link=ID)=>[
 card("dav","n1",["FN:Nora Field","TEL;TYPE=CELL,PREF:(312) 555-0142","EMAIL;TYPE=HOME:nora@example.com","BDAY:1980-03-08","TITLE:Music teacher","X-GOREECLOUD-LINK:"+link,...extra]),
 card("radicale","n2",["FN:Nora Field","TEL;TYPE=CELL:312 555 0142","TEL;TYPE=WORK:(312) 555-0157","EMAIL;TYPE=HOME:Nora@Example.com","TITLE:Teacher","X-GOREECLOUD-LINK:"+link])];

test("a linked person is one entry, and everybody else stays as they are",()=>{
 const [a,b]=nora(),ben=card("radicale","b",["FN:Ben Okafor"]),amara=card("dav","a",["FN:Amara Cole"]);
 const list=people([b,ben,a,amara]);
 assert.deepEqual(list.map(p=>[p.main.name,p.places,p.linked]),[["Ben Okafor",["radicale"],false],["Nora Field",["dav","radicale"],true],["Amara Cole",["dav"],false]]);
 assert.deepEqual(["all","dav","radicale","both"].map(show=>list.filter(p=>inPlace(p,show)).length),[3,2,2,1]);
 assert.deepEqual(list.map(placeLabel),["In Radicale","In DAV and Radicale","In DAV"]);
});
test("a doubtful link hides nobody",()=>{
 const [a,b]=nora(),count=(...cards)=>people(cards).length;
 assert.equal(count(a),1);assert.equal(people([a])[0].linked,false);
 assert.equal(count(a,b,card("radicale","n3",["FN:Third","X-GOREECLOUD-LINK:"+ID])),3);
 assert.equal(count(card("dav","x",["FN:X","X-GOREECLOUD-LINK:"+ID]),card("dav","y",["FN:Y","X-GOREECLOUD-LINK:"+ID])),2);
 assert.equal(count(a,{...b,trashed:true}),2);
 assert.equal(count(a,card("radicale","g",["FN:Group","X-ADDRESSBOOKSERVER-KIND:group","X-GOREECLOUD-LINK:"+ID])),2);
 for(const bad of ["","no","../"+ID,ID.toUpperCase()])assert.equal(count(...nora([],bad)),2,bad);
 assert.equal(count(card("dav","x",["FN:X","X-GOREECLOUD-LINK:"+ID,"X-GOREECLOUD-LINK:"+OTHER]),b),2);
});
test("the same address on two servers is two different contacts",()=>{
 const raw=["FN:Same"],a={...card("dav","s",raw),href:"/owen/book/s.vcf"},b={...card("radicale","s",raw),href:"/owen/book/s.vcf"};
 assert.notEqual(cardId(a),cardId(b));assert.equal(people([a,b]).length,2);
});
test("linking and undoing it change one line only",()=>{
 const a=card("dav","a",["FN:Amara Cole","X-OTHER-APP;TYPE=x:keep, this","NOTE:Long "+"text ".repeat(40)]);
 const linked=linkedRaw(a,ID);assert.equal(linkId({raw:linked}),ID);
 assert.equal(unlinkedRaw({raw:linked}).replace(/\r\n /g,""),a.raw);
 assert.equal(values(linkedRaw(again(a,linked),OTHER),"X-GOREECLOUD-LINK").length,1);
 assert.throws(()=>linkedRaw(a,"x\r\nEVIL:1"));assert.throws(()=>linkedRaw({...a,etag:""},ID));assert.throws(()=>linkedRaw({...a,group:true},ID));
});
test("differences name what is missing and what has to be chosen",()=>{
 const [p]=people(nora());
 assert.deepEqual(differences(p).map(d=>[d.label,d.kind,d.dav,d.radicale,d.from]),[
  ["Job title","choose","Music teacher","Teacher",null],["Birthday","missing","1980-03-08","","dav"],["Work phone","missing","","(312) 555-0157","radicale"]]);
 assert.equal(onlyIn(p,"phone","312-555-0157"),"radicale");assert.equal(onlyIn(p,"phone","(312) 555-0142"),null);assert.equal(onlyIn(p,"birthday"),"dav");assert.equal(onlyIn(p,"title"),null);
 assert.deepEqual(differences(people([nora()[0]])[0]),[]);
});
test("settling writes only what was chosen, and at most one card for each place",()=>{
 const [p]=people(nora(["X-OTHER-APP:keep"])),d=Object.fromEntries(differences(p).map(x=>[x.label,x.id]));
 const all=settle(p,{[d["Job title"]]:"dav",[d.Birthday]:"dav",[d["Work phone"]]:"radicale"});
 assert.deepEqual(all.map(x=>x.old.place).sort(),["dav","radicale"]);
 const done=people(p.cards.map(c=>again(c,all.find(x=>x.old===c).raw)))[0];
 assert.equal(done.linked,true);assert.deepEqual(differences(done),[]);assert.match(done.main.raw,/X-OTHER-APP:keep/);assert.equal(done.cards[1].title,"Music teacher");
 const one=settle(p,{[d.Birthday]:"dav"});assert.equal(one.length,1);assert.equal(one[0].old.place,"radicale");assert.equal(parse(one[0].raw).title,"Teacher");
 assert.deepEqual(settle(p,{}),[]);
 assert.throws(()=>settle(p,{[d.Birthday]:"radicale"}),/Compare again/);assert.throws(()=>settle(p,{gone:"dav"}),/Compare again/);
});
test("an edit is carried to the other card without touching other differences",()=>{
 const [a,b]=nora(),rows=labeledRows(a,"TEL");
 const after={...a,note:"Lessons on Tuesdays",phoneEdits:[{...rows[0],value:"(312) 555-0199"},{value:"(312) 555-0100",type:"HOME",source:null,editable:true,preferred:false}],websites:["https://example.com"]};
 const saved=again(b,makeCard(carryOver(a,after,b),b));
 assert.deepEqual([saved.note,saved.title,saved.birthday,saved.websites],["Lessons on Tuesdays","Teacher","",["https://example.com"]]);
 assert.deepEqual(saved.phone,["(312) 555-0199","(312) 555-0157","(312) 555-0100"]);
 const removed=again(b,makeCard(carryOver(a,{...a,phoneEdits:[]},b),b));assert.deepEqual(removed.phone,["(312) 555-0157"]);
 // Nothing changed here, so nothing changes there. An unchanged card is written back as it was.
 assert.equal(makeCard(carryOver(a,{...a},b),b).replace(/\r\n /g,""),b.raw.replace(/\r\n /g,""));
 const chosen=again(b,makeCard(carryOver(b,{...b,phoneEdits:labeledRows(b,"TEL").map(r=>({...r,preferred:r.type==="WORK"}))},a),a));
 assert.deepEqual(labeledRows(chosen,"TEL").filter(r=>r.preferred).map(r=>r.value),["(312) 555-0157"]);
});
test("suggestions pair each person once and respect a no",()=>{
 const d=[card("dav","e",["FN:Elise Hart","TEL:(312) 555-0126"]),card("dav","t",["FN:Theo Banks","EMAIL:theo@example.com"]),card("dav","m",["FN:Mia Rowe","TEL:(312) 555-0148"]),card("dav","h",["FN:Hugo Lind","TEL:(312) 555-0118"])];
 const r=[card("radicale","e2",["FN:E. Hart","TEL:312-555-0126"]),card("radicale","t2",["FN:Theodore Banks","EMAIL:THEO@example.com"]),card("radicale","m2",["FN:Mia Rowe","EMAIL:mia@example.com"]),card("radicale","h2",["FN:Hugo Lind","TEL:(312) 555-0118"]),card("radicale","h3",["FN:Hanna Lind","TEL:(312) 555-0118"])];
 const list=suggestions([...r,...d]);
 assert.deepEqual(list.map(p=>[p.dav.name,p.radicale.name,p.reason]).sort(),[["Elise Hart","E. Hart","Same phone number"],["Hugo Lind","Hugo Lind","Same name and number"],["Mia Rowe","Mia Rowe","Same name only"],["Theo Banks","Theodore Banks","Same email"]]);
 const no=again(d[0],apartRaw(d[0],r[0]));assert.ok(!suggestions([no,...d.slice(1),...r]).some(p=>p.dav.uid==="e"));
 assert.equal(suggestions([...nora()]).length,0);assert.equal(suggestions([card("dav","a",["TEL:12"]),card("radicale","b",["TEL:12"])]).length,0);
 assert.throws(()=>apartRaw(d[0],d[1]));
});
test("a copy is complete, and counts only when it arrived unchanged",()=>{
 const a=card("dav","c",["FN:Cara Moss","TEL:(312) 555-0171","X-OTHER-APP:keep","X-GOREECLOUD-FAVORITE:TRUE","X-GOREECLOUD-LINK:"+ID]);
 const raw=copyRaw(a);assert.match(raw,/X-OTHER-APP:keep/);assert.equal(linkId({raw}),null);
 const there={...parse(raw),href:"/owen/family/c.vcf",etag:'"9"'};
 assert.equal(arrived(raw,[there]),there);assert.equal(arrived(raw,[]),null);assert.equal(arrived(raw,[there,there]),null);
 assert.equal(arrived(raw,[{...there,phone:[],raw:there.raw.replace(/TEL.*\r\n/,"")}]),null);assert.equal(arrived(raw,[{...there,favorite:false}]),null);
});
test("copy confirmation preserves opaque values, multiplicity and the requested link",()=>{
 const a=card("dav","opaque",["FN:Fixture","X-OTHER-APP;TYPE=custom:keep","X-OTHER-APP;TYPE=custom:keep","X-OTHER-APP:second"]);
 const raw=linkedRaw(a,ID),confirmed=again(a,raw);
 assert.equal(arrived(raw,[confirmed]),confirmed);
 for(const altered of [
  raw.replace("X-OTHER-APP;TYPE=custom:keep\r\n",""),
  raw.replace("X-OTHER-APP:second","X-OTHER-APP:changed"),
  unlinkedRaw(confirmed),
  raw.replace("TYPE=custom","TYPE=other")
 ])assert.equal(arrived(raw,[again(a,altered)]),null);
 const lines=raw.trimEnd().split("\r\n"),reordered=[lines[0],...lines.slice(1,-1).reverse(),lines.at(-1)].join("\r\n")+"\r\n";
 assert.equal(arrived(raw,[again(a,reordered)])?.uid,a.uid);
});
test("a number that another app saved in its own form is never changed or lost, and the difference stays visible",()=>{
 const link="X-GOREECLOUD-LINK:"+ID,mine=card("radicale","i",["FN:Iris Vance","TEL;TYPE=CELL:3125550101",link]),phone=card("dav","j",["FN:Iris Vance","TEL;type=CELL;type=VOICE;type=pref:3125550101",link]);
 assert.deepEqual(differences(people([mine,phone])[0]),[]);
 const row=labeledRows(mine,"TEL")[0];
 const changed=again(phone,makeCard(carryOver(mine,{...mine,phoneEdits:[{...row,value:"3125550199"}]},phone),phone));
 assert.deepEqual(changed.phone,["3125550101","3125550199"]);assert.match(changed.raw,/type=CELL;type=VOICE;type=pref:3125550101/);
 const now=again(mine,makeCard({...mine,phoneEdits:[{...row,value:"3125550199"}]},mine));
 assert.deepEqual(differences(people([now,changed])[0]).map(d=>[d.dav,d.from]),[["3125550101","dav"]]);
});
test("the list finds a linked person by either card, keeps places apart and shows everybody once",()=>{
 const [a,b]=nora(),ben=card("radicale","b",["FN:Ben Okafor","TEL:(312) 555-0199"]),amara=card("dav","a",["FN:Amara Cole","TEL:(312) 555-0199"]),old=card("dav","o",["FN:Old","X-GOREECLOUD-ARCHIVED:TRUE"]),gone=card("radicale","x",["FN:Gone","X-GOREECLOUD-TRASHED:TRUE"]);
 const group=card("dav","g",["FN:Family","X-ADDRESSBOOKSERVER-KIND:group","X-ADDRESSBOOKSERVER-MEMBER:urn:uuid:n1","X-ADDRESSBOOKSERVER-MEMBER:urn:uuid:b"]),all=[b,ben,a,amara,old,gone,group];
 const names=o=>listing(all,o).map(p=>p.main.name);
 assert.deepEqual(names({}),["Amara Cole","Ben Okafor","Nora Field"]);assert.deepEqual(names({sort:"reverse"}),["Nora Field","Ben Okafor","Amara Cole"]);
 assert.deepEqual(names({show:"dav"}),["Amara Cole","Nora Field"]);assert.deepEqual(names({show:"radicale"}),["Ben Okafor","Nora Field"]);assert.deepEqual(names({show:"both"}),["Nora Field"]);
 assert.deepEqual(names({query:"555-0157"}),["Nora Field"]);assert.deepEqual(names({query:"music"}),["Nora Field"]);
 assert.deepEqual(names({scope:"archive"}),["Old"]);assert.deepEqual(names({scope:"trash"}),["Gone"]);assert.deepEqual(names({scope:"groups"}),["Family"]);
 // The group is in DAV. Ben has the same identifier as a member, but he is in Radicale, so he is not in it.
 assert.deepEqual(names({scope:"g:"+cardId(group)}),["Nora Field"]);assert.deepEqual(names({scope:"g:dav:/gone.vcf"}),[]);
 // The same number in two places is a matter for linking, not a duplicate in one address book.
 assert.deepEqual(names({mode:"duplicates"}),[]);assert.equal(duplicateCount(all),0);
 assert.equal(duplicateCount([...all,card("radicale","b2",["FN:Benny","TEL:3125550199"])]),2);
});
test("the page of a linked person shows every detail once and marks what one place has alone",()=>{
 const [p]=people(nora()),rows=personFacts(p,"en-US").map(r=>[r.icon,r.value,r.only]);
 assert.deepEqual(rows,[["phone","(312) 555-0142",null],["phone","(312) 555-0157","radicale"],["mail","nora@example.com",null],["cake",rows[3][1],"dav"]]);
 const [q]=people([card("dav","n1",["FN:N","BDAY:1980-03-08","X-GOREECLOUD-LINK:"+ID]),card("radicale","n2",["FN:N","BDAY:1980-03-09","X-GOREECLOUD-LINK:"+ID])]);
 assert.deepEqual(personFacts(q,"en-US").map(r=>r.only),[null]);
 const g=(place,book,uid)=>({...card(place,"g"+uid+book,["FN:"+place+book,"X-ADDRESSBOOKSERVER-KIND:group","X-ADDRESSBOOKSERVER-MEMBER:urn:uuid:"+uid]),href:"/owen/"+book+"/g.vcf"});
 assert.deepEqual(personGroups(p,[g("dav","home","n1"),g("dav","other","n1"),g("radicale","family","n1"),g("radicale","family","n2")]).map(x=>x.name),["davhome","radicalefamily"]);
});
