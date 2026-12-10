import test from 'node:test';
import assert from 'node:assert/strict';
import {Dav,snapshotRows} from './dav.js';
const D="DAV:", C="urn:ietf:params:xml:ns:carddav";
const el=(localName,children=[],textContent="",namespaceURI=D)=>({localName,children,textContent,namespaceURI});
const status=s=>el("status",[],s);
const props=(fields=[el("getetag",[],'"a"'),el("address-data",[],"synthetic",C)],s="HTTP/1.1 200 OK")=>el("propstat",[el("prop",fields),status(s)]);
const row=(href,...parts)=>el("response",[el("href",[],href),...(parts.length?parts:[props()])]);
const root=(...rows)=>el("multistatus",rows);
const parse=r=>snapshotRows(r,h=>new Dav("https://fixture.example","fixture","synthetic").path(h));
test("unique rows and valid empty snapshot",()=>{
 assert.deepEqual(parse(root()).length,0);
 assert.equal(parse(root(row("/fixture/book/a.vcf"),row("/fixture/book/b.vcf"))).length,2);
});
test("duplicate canonical href and response-level failure fail closed",()=>{
 assert.throws(()=>parse(root(row("/fixture/book/a.vcf"),row("https://fixture.example/fixture/book/a.vcf"))),/Duplicate/);
 assert.throws(()=>parse(root(row("/fixture/book/a.vcf",props(),status("HTTP/1.1 403 Forbidden")))));
});
test("malformed status, multiple success blocks and duplicate properties fail closed",()=>{
 assert.throws(()=>parse(root(row("/fixture/book/a.vcf",props(undefined,"HTTP/1.1 500 Error 200")))));
 assert.throws(()=>parse(root(row("/fixture/book/a.vcf",props(),props()))));
 assert.throws(()=>parse(root(row("/fixture/book/a.vcf",props([el("getetag"),el("getetag")])))));
});
