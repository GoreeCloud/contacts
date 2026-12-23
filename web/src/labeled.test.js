import test from 'node:test';import assert from 'node:assert/strict';
import {parse,makeCard,labeledRows,unfold} from './cards.js';
const card=(body,version="3.0")=>parse("BEGIN:VCARD\r\nVERSION:"+version+"\r\nUID:fixture\r\nFN:Fixture\r\nN:Fixture;;;;\r\n"+body+"\r\nEND:VCARD\r\n");
test("change one label and number, preserve all unrelated and grouped fields",()=>{
 const old=card("TEL;TYPE=HOME:123\r\nTEL;TYPE=WORK:456\r\nitem1.TEL;TYPE=CELL,VOICE:789\r\nitem1.X-ABLabel:Imported\r\nEMAIL;TYPE=HOME:a@example.invalid");
 const rows=labeledRows(old,"TEL");assert.equal(rows[0].type,"HOME");assert.equal(rows[2].editable,false);
 const raw=makeCard({...old,phoneEdits:[{...rows[0],value:"321",type:"CELL"},rows[1],rows[2],{value:"555",type:"FAX",source:null,editable:true}]},old);
 for(const line of ["TEL;TYPE=CELL:321","TEL;TYPE=WORK:456","item1.TEL;TYPE=CELL,VOICE:789","item1.X-ABLabel:Imported","EMAIL;TYPE=HOME:a@example.invalid","TEL;TYPE=FAX:555"])assert.ok(unfold(raw).includes(line));
 const next=parse(raw);assert.doesNotMatch(makeCard({...next,phoneEdits:labeledRows(next,"TEL").filter(r=>r.type!=="WORK")},next),/TEL;TYPE=WORK:456/);
});
test("advanced imported fields and duplicate source references rejected",()=>{
 const old=card("TEL;TYPE=HOME,VOICE:123\r\nTEL;TYPE=WORK:456"),rows=labeledRows(old,"TEL");
 assert.throws(()=>makeCard({...old,phoneEdits:rows.slice(1)},old));
 assert.throws(()=>makeCard({...old,phoneEdits:[...rows,rows[1]]},old));
 assert.throws(()=>makeCard({...old,phoneEdits:[{...rows[0],value:"999"},rows[1]]},old));
});
test("v4 text values and existing URI values",()=>{
 const old=card("TEL;TYPE=cell:tel:+15551234567\r\nTEL;TYPE=work;VALUE=text:456","4.0"),rows=labeledRows(old,"TEL");
 assert.equal(rows[0].editable,false);assert.equal(rows[1].editable,true);
 const raw=makeCard({...old,phoneEdits:[rows[0],{...rows[1],type:"HOME",value:"987"}]},old);
 assert.ok(unfold(raw).includes("TEL;TYPE=cell:tel:+15551234567"));assert.ok(unfold(raw).includes("TEL;VALUE=text;TYPE=HOME:987"));
});
test("new typed fields and control characters",()=>{
 const data={name:"Fixture",group:false,phoneEdits:[{value:"123",type:"CELL",source:null,editable:true}],emailEdits:[{value:"test@example.invalid",type:"WORK",source:null,editable:true}]};
 const raw=makeCard(data);assert.match(raw,/TEL;TYPE=CELL:123/);assert.match(raw,/EMAIL;TYPE=WORK:test@example.invalid/);
 assert.throws(()=>makeCard({...data,phoneEdits:[{...data.phoneEdits[0],value:"123\nFN:fake"}]}));
});

test("choosing a preferred value takes it from the others, but not from a kept field",async()=>{
 const {prefer}=await import("./labeled.js");
 const rows=[{value:"1",preferred:true,editable:true},{value:"2",preferred:false,editable:true},{value:"3",preferred:true,editable:false}];
 assert.deepEqual(prefer(rows,1,true).map(r=>r.preferred),[false,true,true]);
 assert.deepEqual(prefer(rows,0,false).map(r=>r.preferred),[false,false,true]);
 assert.deepEqual(rows.map(r=>r.preferred),[true,false,true]);
});
