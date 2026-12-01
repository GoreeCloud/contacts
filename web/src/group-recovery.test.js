import test from "node:test";
import assert from "node:assert/strict";
import {parse} from "./cards.js";
import {readCard} from "./import.js";
import {parseBackup} from "./backup-recovery.js";
import {parseGroup,previewGroups,verifyGroup,groupConfirmed} from "./group-recovery.js";
const enc=s=>new TextEncoder().encode(s);
const raw="BEGIN:VCARD\r\nVERSION:3.0\r\nUID:g\r\nFN:Fixture group\r\nN:Group;;;;\r\nX-ADDRESSBOOKSERVER-KIND:group\r\nX-ADDRESSBOOKSERVER-MEMBER:urn:uuid:a\r\nEND:VCARD\r\n";
const member={...parse("BEGIN:VCARD\r\nVERSION:3.0\r\nUID:a\r\nFN:Fixture member\r\nEND:VCARD\r\n"),href:"/fixture/book/a.vcf",etag:'"1"'};
test("ordinary legacy and standard group recovery keeps raw identity and membership",()=>{
 const g=parseGroup(raw),modern=parseGroup(raw.replace("VERSION:3.0","VERSION:4.0").replace("X-ADDRESSBOOKSERVER-KIND","KIND").replace("X-ADDRESSBOOKSERVER-MEMBER","MEMBER"));
 assert.deepEqual(g.members,["a"]);assert.deepEqual(modern.members,g.members);assert.equal(modern.uid,"g");
 const data=parseBackup(enc(member.raw+raw));assert.equal(data.groupCards.length,1);
 const plan=previewGroups(data.groupCards,[member])[0];assert.ok(plan.ready);assert.deepEqual(plan.members,[member]);assert.equal(verifyGroup(plan,[member]).raw,raw);
 assert.ok(groupConfirmed(g,[member,g]));assert.ok(!groupConfirmed(g,[{...g,members:[]}]));
});
test("group recovery blocks missing, ambiguous, inactive, weak and changed members and existing group UID",()=>{
 const g=parseGroup(raw),plan=previewGroups([g],[member])[0];
 for(const fresh of [[],[{...member,archived:true}],[{...member,trashed:true}],[{...member,etag:'W/"1"'}],[{...member,etag:'"1"\n'}],[member,{...member,href:"/fixture/book/b.vcf"}],[member,g],[{...member,raw:member.raw.replace("UID:a","UID:b")}], [{...member,raw:member.raw.replace("END:VCARD","KIND:Group\r\nEND:VCARD")}]]){
  assert.ok(!previewGroups([g],fresh)[0].ready);assert.throws(()=>verifyGroup(plan,fresh));
 }
 assert.throws(()=>verifyGroup(plan,[{...member,etag:'"2"'}]));
 assert.throws(()=>verifyGroup(plan,[{...member,raw:member.raw.replace("Fixture member","Changed")}]));
});
test("unsupported metadata, nested or duplicate member references stay excluded; individual import stays strict",()=>{
 for(const bad of [raw.replace("urn:uuid:a","mailto:fixture@example.invalid"),raw.replace("urn:uuid:a","urn:uuid:g"),raw.replace("X-ADDRESSBOOKSERVER-MEMBER:","X-ADDRESSBOOKSERVER-MEMBER;TYPE=HOME:"),raw.replace("END:VCARD","X-ADDRESSBOOKSERVER-MEMBER:urn:uuid:a\r\nEND:VCARD"),raw.replace("END:VCARD","UID:another\r\nEND:VCARD"),raw.replace("END:VCARD","PHOTO:https://fixture.invalid/p.jpg\r\nEND:VCARD")])assert.throws(()=>parseGroup(bad));
 assert.throws(()=>readCard(enc(raw)));
 const excluded=parseBackup(enc(raw.replace("urn:uuid:a","mailto:fixture@example.invalid")));assert.equal(excluded.groups,1);assert.equal(excluded.groupCards.length,0);
});
