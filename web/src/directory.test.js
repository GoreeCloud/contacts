import test from 'node:test';import assert from 'node:assert/strict';import {directory,duplicatePaths,phoneKey,sectionStarts} from './directory.js';
const a={href:'/a.vcf',uid:'a',name:'Álvaro',org:'Zoo',email:['A@EXAMPLE.invalid'],phone:['+1 (205) 555-0100'],note:'secret',group:false};
const b={href:'/b.vcf',uid:'b',name:'Béa',org:'Alpha',email:['a@example.invalid'],phone:['12055550100','12055550100'],group:false};
const c={href:'/c.vcf',uid:'c',name:'C',org:'',email:[],phone:[],group:false};
const g={href:'/g.vcf',uid:'all',name:'Family',org:'',email:['a@example.invalid'],phone:[],group:true,members:['b']};
const all=[a,b,c,g];
test('accent and phone search excludes notes',()=>{assert.deepEqual(directory(all,{query:'alvaro'}),[a]);assert.deepEqual(directory(all,{query:'2055550100'}),[a,b]);assert.deepEqual(directory(all,{query:'secret'}),[]);assert.equal(phoneKey('5550100 ext 1'),'');});
test('filters, stable sorts and group scope',()=>{assert.deepEqual(directory(all,{sort:'org'}),[b,a,c]);assert.deepEqual(directory(all,{sort:'reverse'}),[c,b,a]);assert.deepEqual(directory(all,{mode:'email'}),[a,b]);assert.deepEqual(directory(all,{scope:'g:/g.vcf'}),[b]);assert.deepEqual(directory(all,{scope:'groups',mode:'phone'}),[g]);});
test('duplicates require separate resource identities, exclude groups',()=>{assert.deepEqual([...duplicatePaths(all)].sort(),['/a.vcf','/b.vcf']);assert.deepEqual(directory(all,{mode:'duplicates'}),[a,b]);assert.equal(duplicatePaths([b,g]).size,0);});

test("section jump uses displayed order and first occurrence",()=>{
 const cards=[{name:"Élodie"},{name:"Evan"},{name:"Zoe"},{name:"123"},{name:"李明"},{name:"9"}];
 assert.deepEqual(sectionStarts(cards),[["E",0],["Z",2],["#",3],["李",4]]);
 assert.deepEqual(sectionStarts([...cards].reverse(),"reverse"),[["#",0],["李",1],["Z",3],["E",4]]);
 assert.deepEqual(sectionStarts(cards,"org"),[]);
 assert.deepEqual(sectionStarts([]),[]);
});
