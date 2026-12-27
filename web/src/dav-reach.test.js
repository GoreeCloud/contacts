import test from "node:test";
import assert from "node:assert/strict";
import {Dav,knownServer,knownPlaces} from "./dav.js";
const says=(body,ok=true)=>async()=>({ok,json:async()=>body});
test("the server is taken from the gateway only when it is a plain HTTPS address",async()=>{
 assert.equal(await knownServer(says({server:"https://dav.example"})),"https://dav.example");
 for(const bad of [{},null,{server:"http://dav.example"},{server:"https://dav.example/path"},{server:"https://user@dav.example"},{server:7}])assert.equal(await knownServer(says(bad)),null);
 assert.equal(await knownServer(says({server:"https://dav.example"},false)),null);
 assert.equal(await knownServer(async()=>{throw TypeError("NetworkError when attempting to fetch resource.")}),null);
 assert.equal(await knownServer(async()=>({ok:true,json:async()=>JSON.parse("<html>")})),null);
});
test("a lost connection is told in plain words, and a change is not called failed",async t=>{
 const c=new Dav("https://dav.example","alice","synthetic-only");
 t.mock.method(globalThis,"fetch",async()=>{throw TypeError("NetworkError when attempting to fetch resource.")});
 await assert.rejects(c.books(),{message:"Can't reach Contacts. Check your connection and try again."});
 await assert.rejects(c.save("/alice/book/","x"),{message:"Can't reach Contacts. Your change may not be saved. Check your connection, then refresh before you try again."});
 t.mock.method(globalThis,"fetch",async()=>{throw new DOMException("signal timed out","TimeoutError")});
 await assert.rejects(c.books(),{message:"Contacts took too long to answer. Check your connection and try again."});
 t.mock.method(globalThis,"fetch",async()=>new Response("",{status:502}));
 await assert.rejects(c.books(),/can't reach your contacts server/);
});
test("one or two servers are taken from the gateway, and a strange answer counts as none",async()=>{
 const r={place:"radicale",server:"https://carddav.example"},d={place:"dav",server:"https://dav.example"};
 assert.deepEqual(await knownPlaces(says({server:r.server,places:[r,d]})),[r,d]);assert.deepEqual(await knownPlaces(says({server:r.server})),[r]);
 for(const places of [[],[r,r],[r,{...d,server:r.server}],[r,{...d,place:"other"}],[r,{...d,server:"http://dav.example"}],[r,d,{place:"dav",server:"https://x.example"}],7])assert.equal(await knownPlaces(says({server:r.server,places})),null);
});
