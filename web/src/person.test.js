import test from "node:test";import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {TINTS,contactLinks,dialTarget,facts,formatAddress,formatDay,groupsOf,headline,initials,mailTarget,tint,webTarget} from "./person.js";
import {parse} from "./cards.js";
import {sections} from "./directory.js";
import {shortRead} from "./read-status.js";
import {GC,KEYLINE} from "./icon-data.js";
const card=(...lines)=>parse(["BEGIN:VCARD","VERSION:3.0","UID:one","FN:Example Person",...lines,"END:VCARD",""].join("\r\n"));

test("initials come from the first and last word in any script",()=>{
 for(const [name,want] of [["Ada Lovelace","AL"],["Ada","A"],["Élise de Example","ÉE"],["E\u0301lise","É"],["(Work) 24h","W2"],["山田 花子","山花"],["𝒜 b","𝒜B"],["  ","?"],["***","?"],[undefined,"?"]])assert.equal(initials(name),want,String(name));
});
test("a face keeps its color and every color is used",()=>{
 assert.equal(tint({uid:"one",href:"/a"}),tint({uid:"one",href:"/b",name:"New name"}));
 const used=new Set(Array.from({length:200},(_,i)=>tint({uid:"person-"+i})));assert.equal(used.size,TINTS);
 assert.ok(tint({uid:"",href:"",name:"x"})>=0);
});
test("dial links accept plain numbers only",()=>{
 assert.equal(dialTarget("+1 (205) 555-0100"),"+12055550100");assert.equal(dialTarget("tel:555.0100"),"5550100");assert.equal(dialTarget("911"),"911");
 for(const v of ["*21*5550100#","555-0100 ext. 4","5550100;phone-context=x","12","1234567890123456","+","",null,"javascript:1"])assert.equal(dialTarget(v),"",String(v));
});
test("mail links cannot carry extra headers or recipients",()=>{
 assert.equal(mailTarget("mailto:ada@example.com"),"ada@example.com");assert.equal(mailTarget("a?bcc=x&y@example.com"),"a%3Fbcc%3Dx%26y@example.com");
 for(const v of ["a@b@c","a,b@example.com","a@example.com;c@example.com","a b@example.com","a@example.com\r\nBcc:x","nobody","","x".repeat(250)+"@example.com"])assert.equal(mailTarget(v),"",v);
});
test("only plain web addresses become links",()=>{
 assert.equal(webTarget("https://example.com/notes"),"https://example.com/notes");
 for(const v of ["javascript:alert(1)","data:text/html,x","//example.com","example.com","https://user:pass@example.com","https://exa mple.com","file:///etc","ftp://example.com",""])assert.equal(webTarget(v),"",v);
});
test("days are written out without shifting and odd values stay as they are",()=>{
 assert.equal(formatDay("1980-12-10","en-US"),"December 10, 1980");assert.equal(formatDay("0099-01-01","en-US"),"January 1, 99");
 for(const v of ["2001-02-29","--12-10","soon"])assert.equal(formatDay(v,"en-US"),v);
});
test("addresses read naturally and skip empty parts",()=>{
 assert.equal(formatAddress(["","","12 Sample Street","Springfield","IL","62701","US"]),"12 Sample Street, Springfield, IL 62701, US");assert.equal(formatAddress(Array(7).fill(" ")),"");
});
test("actions use the preferred number, prefer a mobile for messages and never a fax",()=>{
 const c=card("TEL;TYPE=FAX:5550001","TEL;TYPE=HOME,PREF:5550002","TEL;TYPE=CELL:5550003","EMAIL;TYPE=WORK:not an address","EMAIL;TYPE=HOME:b@example.com");
 assert.deepEqual(contactLinks(c),{call:"5550002",message:"5550003",email:"b@example.com"});
 assert.deepEqual(contactLinks(card("TEL;TYPE=FAX:5550001")),{call:"",message:"",email:""});
});
test("facts show every filled field once, with a link only where it is safe",()=>{
 const c=card("TITLE:Engineer","ORG:Example Works","TEL;TYPE=CELL,PREF:+1 555 0100","TEL;TYPE=FAX:5550101","TEL:front desk","EMAIL:a@example.com","ADR;TYPE=HOME:;;12 Sample Street;Springfield;;;","URL:https://example.com/","URL:javascript:x","BDAY:1980-12-10","X-GOREECLOUD-RELATED;TYPE=friend:Grace");
 assert.deepEqual(facts(c,"en-US").map(f=>[f.icon,f.shown,f.label,f.href]),[["phone","+1 555 0100","Mobile, preferred","tel:+15550100"],["phone","5550101","Fax",""],["phone","front desk","Phone",""],["mail","a@example.com","Email","mailto:a@example.com"],["map-pin","12 Sample Street, Springfield","Home",""],["link","example.com","Website","https://example.com/"],["link","javascript:x","Website",""],["cake","December 10, 1980","Birthday",""],["users","Grace","Friend",""]]);
 assert.equal(facts(c)[5].value,"https://example.com/","copying gives the whole address");
 assert.equal(headline(c),"Engineer · Example Works");assert.deepEqual(facts(card()),[]);assert.equal(headline(card()),"");
});
test("groups are found by member identifier, never for a card without one",()=>{
 const groups=[{members:["one"]},{members:["two",""]}];assert.deepEqual(groupsOf({uid:"one"},groups),[groups[0]]);assert.deepEqual(groupsOf({uid:""},groups),[]);
});
test("sections keep the order and the row numbers of the list",()=>{
 const c=(name,org="",group=false)=>({name,org,group});
 const parts=sections([c("Ada"),c("alan"),c("Élise"),c("7th")]);assert.deepEqual(parts.map(p=>[p.label,p.items.map(i=>i.index)]),[["A",[0,1]],["E",[2]],["#",[3]]]);
 assert.deepEqual(sections([c("Ada","Works"),c("Bo","Works"),c("Cy")],"org").map(p=>p.label),["Works","No organization"]);
 assert.deepEqual(sections([c("Family","",true),c("Work","",true)]).map(p=>[p.label,p.items.length]),[["",2]]);assert.deepEqual(sections([]),[]);
});
test("the short status never hides a failed read",()=>{
 assert.match(shortRead({phase:"ready",lastSuccess:0}),/^Updated .*\d/);assert.equal(shortRead({phase:"failed",lastSuccess:1}),"Not up to date");assert.equal(shortRead({phase:"idle",lastSuccess:null}),"");
});
test("every icon used in the app exists",()=>{
 const source=["main.jsx","person.jsx","ui.jsx","person.js","editor.jsx","panels.jsx"].map(f=>readFileSync(new URL(f,import.meta.url),"utf8")).join("\n");
 const names=[...source.matchAll(/(?:Icon name=|icon=)"([a-z-]+)"/g),...source.matchAll(/add\("([a-z-]+)"/g)].map(m=>m[1]);assert.ok(names.length>30);
 for(const n of names)assert.ok(GC[n]||KEYLINE[n],n);
});
test("initials keep strong contrast on every tint in both themes",()=>{
 const css=readFileSync(new URL("style.css",import.meta.url),"utf8");
 const lum=h=>{const [r,g,b]=[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4);return .2126*r+.7152*g+.0722*b;};
 const ratio=(a,b)=>{const [x,y]=[lum(a),lum(b)].sort((p,q)=>q-p);return (x+.05)/(y+.05);};
 const tints=at=>[...at.matchAll(/--(?:sea|coral|plum|amber|leaf|rose):(#[0-9a-f]{6})/g)].map(m=>m[1]);
 const light=tints(css.match(/^:root\{.*$/m)[0]),dark=tints(css.match(/^:root\[data-gc-theme=dark\]\{.*$/m)[0]);
 assert.equal(light.length,6);assert.equal(dark.length,6);for(const t of light)assert.ok(ratio(t,"#202020")>=7,t);for(const t of dark)assert.ok(ratio(t,"#F4F4F4")>=7,t+" "+ratio(t,"#F4F4F4"));
});
