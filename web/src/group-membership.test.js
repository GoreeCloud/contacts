import test from "node:test";
import assert from "node:assert/strict";
import {parse} from "./cards.js";
import {eligibleGroup,groupPlan} from "./group-membership.js";
const c=uid=>({uid,name:uid,href:"/book/"+uid+".vcf",etag:"r",group:false,archived:false,trashed:false});
const group=(line="X-ADDRESSBOOKSERVER-MEMBER:urn:uuid:a")=>({...parse("BEGIN:VCARD\r\nVERSION:3.0\r\nUID:g\r\nFN:Group\r\nX-ADDRESSBOOKSERVER-KIND:group\r\n"+line+"\r\nEND:VCARD\r\n"),href:"/book/g.vcf",etag:"r"});
test("add and remove preserve unrelated members; no-op detected",()=>{
 const a=c("a"),b=c("b"),g=group(),fresh=[a,b,g];
 assert.deepEqual(groupPlan([a,b],g,fresh,"group-add").next.members,["a","b"]);
 assert.deepEqual(groupPlan([a],g,fresh,"group-remove").next.members,[]);
 assert.equal(groupPlan([a],g,fresh,"group-add").changed,false);
});
test("stale, ambiguous and advanced membership rejected",()=>{
 const a=c("a"),g=group();
 assert.throws(()=>groupPlan([a],g,[a,{...g,etag:"new"}],"group-add"));
 assert.throws(()=>groupPlan([a],g,[{...a,etag:"new"},g],"group-add"));
 assert.throws(()=>groupPlan([a],g,[a,{...a,href:"/book/duplicate.vcf"},g],"group-add"));
 assert.equal(eligibleGroup(group("X-ADDRESSBOOKSERVER-MEMBER;TYPE=work:urn:uuid:a")),false);
 assert.equal(eligibleGroup(group("X-ADDRESSBOOKSERVER-MEMBER:mailto:person@example.invalid")),false);
 assert.equal(eligibleGroup(group("X-ADDRESSBOOKSERVER-MEMBER:urn:uuid:a\r\nX-ADDRESSBOOKSERVER-MEMBER:urn:uuid:a")),false);
});
