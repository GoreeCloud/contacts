import test from "node:test";
import assert from "node:assert/strict";
import {managePlan,manageSummary} from "./bulk-manage.js";
const c=(uid,favorite=false)=>({uid,href:"/book/"+uid+".vcf",etag:'"r"',favorite,archived:false,group:false,trashed:false,note:"private"});
test("preflight rejects stale, duplicate, ineligible and oversized selection",()=>{
 const a=c("a"),b=c("b");
 assert.throws(()=>managePlan([a,b],[a,{...b,etag:"changed"}],"archive"));
 assert.throws(()=>managePlan([a,a],[a],"favorite"));
 assert.throws(()=>managePlan([{...a,group:true}],[{...a,group:true}],"favorite"));
 assert.throws(()=>managePlan([],[],"archive"));
 const many=Array.from({length:26},(_,i)=>c(String(i)));
 assert.throws(()=>managePlan(many,many,"archive"));
});
test("metadata changes preserve fields and skip no-ops",()=>{
 const all=[c("a",true),c("b"),c("c"),c("d")];
 const plan=managePlan(all,all,"favorite");
 assert.deepEqual(plan[1].next,{...all[1],favorite:true});
 assert.deepEqual(plan.map(x=>x.changed),[false,true,true,true]);assert.equal(manageSummary({changed:3,skipped:1}),"Done: 3 changed, 1 already set.");
 assert.equal(managePlan([all[0]],all,"unfavorite")[0].next.favorite,false);
 assert.equal(managePlan([all[1]],all,"archive")[0].next.archived,true);
});

test("restoration preserves archive state and rejects wrong scope",()=>{
 const a={...c("a"),archived:true}, t={...a,trashed:true};
 assert.deepEqual(managePlan([t],[t],"restore")[0].next,a);
 assert.deepEqual(managePlan([a],[a],"unarchive")[0].next,{...a,archived:false});
 assert.throws(()=>managePlan([t],[t],"unarchive"));
 assert.throws(()=>managePlan([a],[a],"favorite"));
 assert.throws(()=>managePlan([t],[{...t,etag:"new"}],"restore"));
});
