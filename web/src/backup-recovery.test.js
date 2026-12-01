import test from "node:test";
import assert from "node:assert/strict";
import {seal} from "./offline-envelope.js";
import {parseBackup,unlockBackup,withinRecoveryLimits} from "./backup-recovery.js";
import {planBatch,executeBatch} from "./bulk.js";
const enc=s=>new TextEncoder().encode(s);
const contact="BEGIN:VCARD\r\nVERSION:3.0\r\nUID:a\r\nFN:Fixture\r\nNOTE:private\r\nX-GOREECLOUD-TRASHED:TRUE\r\nEND:VCARD\r\n";
const group="BEGIN:VCARD\r\nVERSION:3.0\r\nUID:g\r\nFN:Family\r\nX-ADDRESSBOOKSERVER-KIND:group\r\nX-ADDRESSBOOKSERVER-MEMBER:urn:uuid:a\r\nEND:VCARD\r\n";
const unsupported="BEGIN:VCARD\r\nVERSION:2.1\r\nUID:u\r\nFN:Unsupported\r\nEND:VCARD\r\n";
test("authenticated preview identifies recoverable records and exclusions",async()=>{
 const pass="fixture-recovery-only",envelope=await seal(enc(contact+group+unsupported),pass);
 const data=await unlockBackup(envelope,pass);
 assert.equal(data.groups,1);assert.equal(data.unsupported,1);assert.equal(data.contacts.length,1);assert.equal(data.contacts[0].raw,contact);
 const plan=planBatch(data.contacts,data.contacts);assert.equal(plan.ready.length,0);assert.equal(plan.skipped.length,1);
 assert.ok(withinRecoveryLimits(data.contacts));assert.ok(!withinRecoveryLimits(plan.ready));
 await assert.rejects(unlockBackup(envelope,"wrong-passphrase"));envelope[envelope.length-1]^=1;await assert.rejects(unlockBackup(envelope,pass));
});
test("rejects duplicate UID including excluded group, malformed UTF-8, incomplete and oversized backups",()=>{
 for(const s of [contact+contact,contact+group.replace("UID:g","UID:a"),contact+"BEGIN:VCARD\r\n",contact+"garbage"])assert.throws(()=>parseBackup(enc(s)));
 assert.throws(()=>parseBackup(new Uint8Array([0xc3,0x28])));
 assert.throws(()=>parseBackup(enc(Array.from({length:501},(_,i)=>contact.replace("UID:a","UID:"+i)).join(""))));
 assert.ok(!withinRecoveryLimits(Array.from({length:51},(_,i)=>({raw:contact.replace("UID:a","UID:"+i)}))));
});
test("only reviewed missing contacts are passed to fresh UID preflight",async()=>{
 const data=parseBackup(enc(contact+contact.replace("UID:a","UID:b")));
 const preview=planBatch(data.contacts,[data.contacts[0]]);
 let writes=0;const result=await executeBatch(preview.ready,[data.contacts[1]],async()=>{writes++});
 assert.equal(writes,0);assert.equal(result.skipped,1);
});
