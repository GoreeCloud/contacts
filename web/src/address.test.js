import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';
import {safePath,readableName} from './address.js';
const origin='https://carddav.example',use=h=>safePath(h,origin,'/fixture/');
const rows=readFileSync(new URL('address-vectors.txt',import.meta.url),'utf8').split('\n').filter(l=>l&&!l.startsWith('#')).map(l=>l.split('\t'));
test('every shared address example gives the agreed answer',()=>{
 assert.ok(rows.length>55);
 for(const [kind,given,want] of rows){
  if(kind==='no'){assert.throws(()=>use(given),/Nothing was loaded or changed/,given);continue;}
  assert.equal(kind,'ok');assert.equal(use(given),want,given);assert.equal(use(want),want,'stable '+want);
  assert.equal(use(origin+given.trim()),want,'absolute '+given);
 }
 for(const v of [undefined,null,1])assert.throws(()=>use(v));
});
test('random names always come back the same, inside the same book',()=>{
 let seed=7;const next=n=>(seed=(seed*48271)%2147483647)%n,odd=[...'ab09 @%?#&+=;:,!\'()*~$é山🍎."<>|^`{}[]'];let used=0;
 for(let i=0;i<4000;i++){
  const name=Array.from({length:1+next(12)},()=>odd[next(odd.length)]).join('');let got;try{got=use('/fixture/book/'+encodeURIComponent(name));}catch{continue;}
  used++;assert.equal(decodeURIComponent(got.slice('/fixture/book/'.length)),name);assert.match(got,/^\/fixture\/book\/(?:[A-Za-z0-9_.~-]|%[0-9A-F]{2})+$/);assert.equal(use(got),got);
 }
 assert.ok(used>3500);
});
test('a book without a name is shown readably',()=>{assert.equal(readableName('/fixture/My%20friends/'),'My friends');});
