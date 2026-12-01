import test from 'node:test';import assert from 'node:assert/strict';
import {parse,makeCard,nameParts,labeledRows,unfold,primaryLine} from './cards.js';import {displayName} from './names.js';
const card=(n,version="3.0")=>parse("BEGIN:VCARD\r\nVERSION:"+version+"\r\nUID:fixture\r\nFN:Display\r\n"+n+"\r\nEND:VCARD\r\n");
test("structured names preserve display and escaped components",()=>{
 const old=card("N:Doe\\;Smith;Jane;A.;Dr.;Jr."),parts=nameParts(old);
 assert.equal(parts.family,"Doe;Smith");assert.equal(displayName(parts),"Dr. Jane A. Doe;Smith Jr.");
 const changed=parse(makeCard({...old,nameEdit:{...parts,given:"Janet"}},old));
 assert.equal(changed.name,"Display");assert.equal(nameParts(changed).given,"Janet");
 assert.deepEqual(nameParts(parse(makeCard({...old,name:"Other"},old))),parts);
});
test("new structured name and read-only advanced imports",()=>{
 const parts={family:"Example",given:"Alice",middle:"",prefix:"",suffix:""};
 const raw=makeCard({name:displayName(parts),nameEdit:parts});
 assert.equal(unfold(raw).filter(l=>l.startsWith("N:")).length,1);
 assert.deepEqual(nameParts(parse(raw)),parts);
 const old=card("N:One,Two;Alice;;;");
 assert.equal(nameParts(old),null);assert.throws(()=>makeCard({...old,nameEdit:parts},old));
 assert.ok(unfold(makeCard({...old,name:"Other"},old)).includes("N:One,Two;Alice;;;"));
 assert.throws(()=>makeCard({name:"Alice",nameEdit:{...parts,given:"Alice\nFN:fake"}}));
});
test("v3 and v4 preferred values are editable without dropping labels",()=>{
 for(const [version,first,second,expected] of [["3.0","TEL;TYPE=WORK:123","TEL;TYPE=CELL,PREF:456","TEL;TYPE=WORK,PREF:123"],["4.0","TEL;VALUE=text;TYPE=WORK:123","TEL;TYPE=CELL;VALUE=text;PREF=1:456","TEL;VALUE=text;TYPE=WORK;PREF=1:123"]]){
 const old=card("N:Example;Alice;;;\r\n"+first+"\r\n"+second,version),rows=labeledRows(old,"TEL");
 assert.ok(rows[1].preferred&&rows[1].editable);assert.equal(primaryLine(old),"456");
 const raw=makeCard({...old,phoneEdits:[{...rows[0],preferred:true},{...rows[1],preferred:false}]},old);
 assert.ok(unfold(raw).includes(expected));assert.equal(labeledRows(parse(raw),"TEL")[1].preferred,false);
 }
});
