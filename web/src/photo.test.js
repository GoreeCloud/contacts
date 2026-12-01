import test from 'node:test';import assert from 'node:assert/strict';
import {embeddedPhoto} from './photo.js';import {readCard} from './import.js';import {makeCard,unfold} from './cards.js';import {shareCard,shareDefaults} from './share.js';
const jpeg="/9j/2Q==";
const raw=line=>"BEGIN:VCARD\r\nVERSION:3.0\r\nUID:fixture\r\nFN:Fixture\r\nN:Fixture;;;;\r\n"+line+"\r\nEND:VCARD\r\n";
test('bounded embedded photo import and preservation, no remote fetch',()=>{
 const line="PHOTO;ENCODING=b;TYPE=JPEG:"+jpeg;
 const c=readCard(new TextEncoder().encode(raw(line)));
 assert.equal(embeddedPhoto(line).base64,jpeg);
 assert.ok(unfold(makeCard({...c,name:"Changed"},c)).includes(line));
 assert.doesNotMatch(shareCard(c,shareDefaults),/PHOTO/);
 assert.equal(embeddedPhoto("PHOTO:https://example.invalid/a.jpg"),null);
 assert.equal(embeddedPhoto("PHOTO;TYPE=JPEG;ENCODING=b:"+"A".repeat(140000)),null);
 assert.throws(()=>readCard(new TextEncoder().encode(raw("NOTE;ENCODING=b:AAAA"))));
 assert.throws(()=>readCard(new TextEncoder().encode(raw("PHOTO:data:image/jpeg;base64,"+jpeg).replace("VERSION:3.0","VERSION:4.0"))));
});
