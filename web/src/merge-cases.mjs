// Writes android/app/src/test/resources/merge-cases.txt: what merge.js makes of many pairs of changes. merge.test.js checks that the
// file still fits merge.js, and MergeTest.kt that the Android app comes to the same. Run it after a change of merge.js.
import fs from "node:fs";
import {merge} from "./merge.js";
export const FILE=new URL("../../android/app/src/test/resources/merge-cases.txt",import.meta.url);
export const answer=(b,m,t,take)=>{const r=merge(b,m,t,take);return [r.raw??"",r.open.map(o=>[o.id,o.label,o.mine,o.theirs].join("\t")).join("\n"),r.also.join("\t")];};
export const lock=parts=>parts.map(p=>Buffer.from(p).toString("base64")).join(" ");
export const unlock=line=>line.split(" ").map(p=>Buffer.from(p,"base64").toString());
function cases(){
 let seed=23;const rnd=n=>{seed=seed*1103515245+12345&0x7fffffff;return(seed>>8)%n;},card=l=>l===null?"":["BEGIN:VCARD","VERSION:3.0","UID:nora",...l,"END:VCARD",""].join("\r\n");
 const many=["TEL;TYPE=CELL:1","TEL;TYPE=WORK,PREF:2","tel;type=home:3","TEL:4","TEL;TYPE=CELL:5","EMAIL;TYPE=HOME:a@x.example","EMAIL:b@x.example","EMAIL;TYPE=WORK;TYPE=PREF:c@x.example","X-C:1","X-C:2","CATEGORIES:F","URL:https://a.example","ADR;TYPE=HOME:;;1 Main St;Springfield;;;","item1.TEL:7","item1.X-ABLabel:Boat","item1.URL:https://b.example",'X-Q;P="a:b";TYPE=z:c:d',"X-GOREECLOUD-FAVORITE:TRUE","X-ADDRESSBOOKSERVER-MEMBER:urn:uuid:a","X-ADDRESSBOOKSERVER-MEMBER:urn:uuid:b"],
  one=["TITLE:Coach","TITLE:Head coach","NICKNAME:Nono","NICKNAME:No\\, no","NOTE:"+"Zürich ä😀 ".repeat(12),"NOTE:b\\nc","ORG:School;Music","ORG:Other","FN:Nora Field","FN:Nora Hill","N:Field;Nora;;;","N:Hill;Nora;;;","REV:1","REV:2","PHOTO;ENCODING=b;TYPE=JPEG:AAAA","PHOTO;ENCODING=b;TYPE=JPEG:BBBB"];
 const pick=()=>{const l=many.filter(()=>!rnd(3)),seen=new Set();for(const x of one.map(x=>[rnd(1000),x]).sort((a,b)=>a[0]-b[0]).map(x=>x[1])){const k=x.split(/[:;]/)[0];if(!seen.has(k)&&rnd(2)){seen.add(k);l.push(x);}}return l;};
 const edit=b=>{const l=b.filter(()=>rnd(4)),has=k=>l.some(x=>x.split(/[:;]/)[0]===k);for(const x of many)if(!b.includes(x)&&!rnd(6))l.push(x);for(const x of one)if(!has(x.split(/[:;]/)[0])&&!rnd(4))l.push(x);return l;};
 const out=[];
 for(let n=0;n<160;n++){const b=pick(),x=card(edit(b)),y=card(edit(b)),from=card(n%16?b:null),first=merge(from,x,y),take=n%2&&first.open.length?Object.fromEntries(first.open.map(o=>[o.id,rnd(2)?"mine":"theirs"])):{};
  out.push(lock([from,x,y,Object.entries(take).map(e=>e.join("\t")).join("\n"),...answer(from,x,y,take)]));}
 return out;
}
if(process.argv[1]===new URL(import.meta.url).pathname){fs.mkdirSync(new URL(".",FILE),{recursive:true});fs.writeFileSync(FILE,cases().join("\n")+"\n");}
