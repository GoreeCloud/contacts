import test from 'node:test';import assert from 'node:assert/strict';
import {parse,makeCard} from './cards.js';import {transferPlan,verifyTransfer,verifyDestination} from './transfer.js';
const card=(uid,body)=>({...parse('BEGIN:VCARD\r\nVERSION:3.0\r\nUID:'+uid+'\r\nFN:'+uid+'\r\nN:'+uid+';;;;\r\n'+body+'\r\nEND:VCARD\r\n'),href:'/book/'+uid+'.vcf',etag:'"rev"'});
test('copy gets new UID and excludes private and advanced properties',()=>{
 const source=card('source','TEL;TYPE=CELL,PREF:5550101234\r\nEMAIL;TYPE=WORK:a@example.invalid\r\nNOTE:private\r\nORG:Fixture\r\nX-GOREECLOUD-FAVORITE:TRUE\r\nitem1.TEL;TYPE=VOICE:123');
 const plan=transferPlan(source),raw=makeCard(plan.data),copy=parse(raw);
 assert.equal(plan.skipped,1);assert.notEqual(copy.uid,source.uid);assert.equal(copy.org,'Fixture');
 assert.match(raw,/TEL;TYPE=CELL,PREF:5550101234/);assert.match(raw,/EMAIL;TYPE=WORK:a@example.invalid/);assert.doesNotMatch(raw,/NOTE:|FAVORITE|item1.TEL/);
});
test('combine adds only missing supported methods, preserves target and preference',()=>{
 const source=card('source','TEL;TYPE=CELL,PREF:+1 (205) 555-0100\r\nEMAIL;TYPE=WORK:NEW@example.invalid\r\nNOTE:source');
 const target=card('target','TEL;TYPE=HOME:12055550100\r\nEMAIL;TYPE=HOME:old@example.invalid\r\nNOTE:target');
 const plan=transferPlan(source,target),raw=makeCard(plan.data,target);
 assert.equal(plan.phones.length,0);assert.equal(plan.emails.length,1);assert.equal(plan.emails[0].preferred,false);
 assert.match(raw,/NOTE:target/);assert.doesNotMatch(raw,/NOTE:source/);assert.match(raw,/TEL;TYPE=HOME:12055550100/);assert.match(raw,/EMAIL;TYPE=WORK:NEW@example.invalid/);assert.equal(parse(raw).uid,'target');
});
test('reject stale and ineligible records',()=>{
 const source=card('source','TEL:123');
 assert.throws(()=>transferPlan(source,source));assert.throws(()=>transferPlan({...source,trashed:true}));
 assert.throws(()=>verifyTransfer(source,[{...source,etag:'"changed"'}]));assert.equal(verifyTransfer(source,[source]),source);
});

test('copy destination must be uniquely present in fresh owned book discovery',()=>{
 const books=[{href:'/a/'},{href:'/b/'}];
 assert.equal(verifyDestination('/b/',books),'/b/');
 assert.throws(()=>verifyDestination('/other/',books));
 assert.throws(()=>verifyDestination('',books));
 assert.throws(()=>verifyDestination('/b/',[...books,books[1]]));
});
