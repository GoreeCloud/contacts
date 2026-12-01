import test from 'node:test';import assert from 'node:assert/strict';import {exportBook} from './export.js';
const contact={href:'/alice/book/a.vcf',raw:'BEGIN:VCARD\nVERSION:3.0\nUID:a\nFN:Example\nNOTE:private\nTEL;TYPE=HOME:123\nEND:VCARD\n'};
const group={href:'/alice/book/g.vcf',raw:'BEGIN:VCARD\r\nVERSION:3.0\r\nUID:g\r\nFN:Family\r\nX-ADDRESSBOOKSERVER-KIND:group\r\nX-ADDRESSBOOKSERVER-MEMBER:urn:uuid:a\r\nEND:VCARD\r\n'};
test('full fidelity and group records, CRLF boundaries',()=>{const out=exportBook([contact,group]);assert.match(out,/NOTE:private\r\nTEL;TYPE=HOME:123/);assert.match(out,/END:VCARD\r\nBEGIN:VCARD/);assert.match(out,/X-ADDRESSBOOKSERVER-MEMBER:urn:uuid:a/);assert.equal(out.match(/BEGIN:VCARD/g).length,2)});
test('reject duplicate, empty, malformed and multiple cards in a resource',()=>{for(const cards of [[],[contact,contact],[{...contact,raw:'BEGIN:VCARD\nEND:VCARD'}],[{...contact,raw:contact.raw+group.raw}]])assert.throws(()=>exportBook(cards));});
