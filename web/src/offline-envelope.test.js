import test from "node:test";
import assert from "node:assert/strict";
import {seal,open} from "./offline-envelope.js";
test("authenticated envelope round trip, randomization, tamper and password rejection",async()=>{
 const data=new TextEncoder().encode("synthetic contact only"),p="fixture-passphrase";
 const one=await seal(data,p),two=await seal(data,p);
 assert.notDeepEqual(one,two);
 assert.ok(!new TextDecoder().decode(one).includes("synthetic contact only"));
 assert.deepEqual(await open(one,p),data);
 await assert.rejects(open(one,"different-passphrase"));
 const changed=one.slice();changed[changed.length-1]^=1;
 await assert.rejects(open(changed,p));await assert.rejects(open(new Uint8Array([1,2,3]),p));
 await assert.rejects(seal(data,"short"));
});
