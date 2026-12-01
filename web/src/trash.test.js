import test from 'node:test';import assert from 'node:assert/strict';
import {parse,makeCard,unfold} from './cards.js';
import {directory,duplicatePaths} from './directory.js';
test('Trash round trip retains UID, typed fields, notes, archived and favorite flags',()=>{
 const raw="BEGIN:VCARD\r\nVERSION:3.0\r\nUID:fixture\r\nFN:Fixture\r\nN:Fixture;;;;\r\nTEL;TYPE=HOME:1234567890\r\nNOTE:private fixture\r\nX-GOREECLOUD-ARCHIVED:TRUE\r\nX-GOREECLOUD-FAVORITE:TRUE\r\nEND:VCARD\r\n";
 const old={...parse(raw),href:'/fixture.vcf'},moved={...parse(makeCard({...old,trashed:true},old)),href:old.href};
 assert.ok(moved.trashed&&moved.archived&&moved.favorite);
 assert.equal(moved.uid,old.uid);assert.equal(moved.note,old.note);
 assert.ok(unfold(moved.raw).includes('TEL;TYPE=HOME:1234567890'));
 assert.deepEqual(directory([moved],{scope:'trash'}),[moved]);
 for(const scope of ['all','archive','favorites','g:/group.vcf'])assert.deepEqual(directory([moved],{scope}),[]);
 const restored={...parse(makeCard({...moved,trashed:false},moved)),href:old.href};
 assert.equal(restored.trashed,false);assert.ok(restored.archived&&restored.favorite);
 assert.deepEqual(directory([restored],{scope:'archive'}),[restored]);
});
test('Trash does not appear in duplicates or group directories',()=>{
 const c={uid:'a',href:'/a.vcf',name:'A',phone:['1234567890'],email:[],trashed:true};
 const other={...c,uid:'b',href:'/b.vcf',trashed:false},group={group:true,href:'/g.vcf',members:['a','b']};
 assert.equal(duplicatePaths([c,other]).size,0);
 assert.deepEqual(directory([c,other,group],{scope:'g:/g.vcf'}),[other]);
});
