import test from "node:test";
import assert from "node:assert/strict";
import {Dav,knownServer,NotAnswering,Refused,RevisionConflict,SignedOut} from "./dav.js";
const says=(body,ok=true)=>async()=>({ok,json:async()=>body});
test("the server is taken from the gateway only when it is a plain HTTPS address",async()=>{
 assert.equal(await knownServer(says({server:"https://dav.example"})),"https://dav.example");
 for(const bad of [{},null,{server:"http://dav.example"},{server:"https://dav.example/path"},{server:"https://user@dav.example"},{server:7}])assert.equal(await knownServer(says(bad)),null);
 assert.equal(await knownServer(says({server:"https://dav.example"},false)),null);
 assert.equal(await knownServer(async()=>{throw TypeError("NetworkError when attempting to fetch resource.")}),undefined);
 assert.equal(await knownServer(async()=>({ok:true,json:async()=>JSON.parse("<html>")})),null);
});
test("a lost connection is told in plain words and is not taken for a silent DAV",async t=>{
 const c=new Dav("https://dav.example","alice","synthetic-only");
 t.mock.method(globalThis,"fetch",async()=>{throw TypeError("NetworkError when attempting to fetch resource.")});
 await assert.rejects(c.books(),{message:"Can't reach Contacts. Check your connection.",lost:true});
 await assert.rejects(c.write("/alice/book/a.vcf","x",null),{lost:true});
 t.mock.method(globalThis,"fetch",async()=>{throw new DOMException("signal timed out","TimeoutError")});
 await assert.rejects(c.books(),{message:"Contacts took too long to answer. Check your connection.",lost:false});
 t.mock.method(globalThis,"fetch",async()=>new Response("",{status:502}));
 await assert.rejects(c.books(),e=>/can't reach GoreeCloud DAV/.test(e.message)&&!e.lost);
 for(const [status,kind] of [[401,SignedOut],[403,Refused],[409,Refused],[413,Refused],[412,RevisionConflict],[500,NotAnswering]]){t.mock.method(globalThis,"fetch",async()=>new Response("",{status}));await assert.rejects(c.write("/alice/book/a.vcf","x",'"1"'),kind);}
 // Deleting somebody who is gone already is done.
 t.mock.method(globalThis,"fetch",async()=>new Response("",{status:404}));await c.remove("/alice/book/a.vcf",'"1"');await assert.rejects(c.write("/alice/book/a.vcf","x",'"1"'),Refused);
 // Starting again ends what is under way.
 t.mock.method(globalThis,"fetch",(u,{signal})=>new Promise((_,no)=>signal.addEventListener("abort",()=>no(signal.reason))));const open=c.books();c.again();await assert.rejects(open,NotAnswering);
});
