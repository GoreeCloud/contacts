import test from "node:test";
import assert from "node:assert/strict";
import {bookOf,listing,groupsWith} from "./book.js";
const card=(href,uid,name,more={})=>({href,uid,name,group:false,members:[],phone:[],email:[],org:"",nickname:"",title:"",archived:false,trashed:false,favorite:false,...more});
const a=card("/owen/home/a.vcf","a","Amara"),b=card("/owen/home/b.vcf","b","Ben",{archived:true}),twin=card("/owen/school/a.vcf","a","Amara at school");
const group=card("/owen/home/g.vcf","g","Family",{group:true,members:["a","b"]});
test("a contact belongs to the address book that its path names",()=>{assert.equal(bookOf(a),"/owen/home/");assert.equal(bookOf(twin),"/owen/school/");});
test("a group shows only people of its own address book, and a group that is gone shows nobody",()=>{
 const all=[twin,group,b,a];
 assert.deepEqual(listing(all,{scope:"g:"+group.href}).map(c=>c.href),[a.href]);
 assert.deepEqual(listing(all,{scope:"g:/owen/home/gone.vcf"}),[]);
 assert.deepEqual(listing(all).map(c=>c.href),[a.href,twin.href]);
 assert.deepEqual(listing(all,{scope:"groups"}),[group]);
});
test("a person is named in the groups of the same address book only",()=>{assert.deepEqual(groupsWith(a,[group]),[group]);assert.deepEqual(groupsWith(twin,[group]),[]);});
