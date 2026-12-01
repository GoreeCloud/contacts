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

import {imageDimensions,displayPhoto,cardPhoto,photoChange} from './photo.js';
const png="iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=";
const bytes=Uint8Array.from(atob(png),c=>c.charCodeAt(0));
test("preflight dimensions and reject oversized images before rendering",()=>{
 assert.deepEqual(imageDimensions(bytes),{mime:"image/png",width:1,height:1});
 assert.ok(displayPhoto(embeddedPhoto("PHOTO;ENCODING=b;TYPE=PNG:"+png)));
 const large=new Uint8Array(bytes);new DataView(large.buffer).setUint32(16,100000);
 const oversized=btoa(Array.from(large,c=>String.fromCharCode(c)).join(""));
 assert.equal(displayPhoto(embeddedPhoto("PHOTO;ENCODING=b;TYPE=PNG:"+oversized)),null);
 assert.equal(imageDimensions(new Uint8Array([255,216,255,192,0,255])),null);
 assert.equal(cardPhoto(raw("PHOTO:https://example.invalid/x")),null);
 assert.equal(cardPhoto(raw("PHOTO;ENCODING=b;TYPE=PNG:"+png+"\r\nPHOTO;ENCODING=b;TYPE=PNG:"+png)),null);
});
test("photo removal is explicit and v4 replacement remains blocked",()=>{
 const old=readCard(new TextEncoder().encode(raw("PHOTO;ENCODING=b;TYPE=PNG:"+png)));
 assert.ok(cardPhoto(makeCard({...old,name:"Changed"},old)));
 assert.equal(cardPhoto(makeCard({...old,photoEdit:""},old)),null);
 assert.throws(()=>photoChange(jpeg,"4.0"));
 assert.throws(()=>photoChange(jpeg,"3.0")); // signature-only bytes are not an image
 assert.deepEqual(photoChange(null,"4.0"),{changed:false,line:null});
});
