import test from 'node:test';
import assert from 'node:assert/strict';
import {Dav,byName,configuredOrigin,typedOrigin} from './dav.js';

test('explicit HTTPS origin and bounded DAV paths',()=>{
 assert.equal(configuredOrigin('https://ONE.example:443/'),'https://one.example');
 const a=new Dav('https://one.example','fixture','synthetic'), b=new Dav('https://two.example:8443','fixture','synthetic');
 assert.equal(a.path('https://one.example/fixture/book/'),'/fixture/book/');
 assert.equal(b.path('/fixture/book/'),'/fixture/book/');
 for(const href of ['https://two.example/fixture/book/','//two.example/fixture/book/','https://one.example:8443/fixture/book/','/other/book/','/fixture/%2e%2e/','https://user@one.example/fixture/book/'])assert.throws(()=>a.path(href));
 for(const origin of ['', 'http://one.example','https://one.example/path','https://one.example:99999','https://user:pass@one.example'])assert.throws(()=>configuredOrigin(origin));
});

test('credential-bearing request remains relative with origin binding',async()=>{
 const old=globalThis.fetch;let called=0;
 globalThis.fetch=async(url,options)=>{called++;assert.equal(url,'/dav/fixture/');assert.equal(options.headers['X-GC-DAV-Origin'],'https://one.example');assert.equal(options.redirect,'error');return {ok:true,status:207};};
 try{const a=new Dav('https://one.example','fixture','synthetic');await a.req('PROPFIND','/fixture/','x');await assert.rejects(()=>a.req('PROPFIND','https://two.example/fixture/','x'));assert.equal(called,1);}
 finally{globalThis.fetch=old;}
});

test('a typed address may leave out https, and nothing else',()=>{
 assert.equal(typedOrigin(' carddav.example '),'https://carddav.example');assert.equal(typedOrigin('carddav.example:8443'),'https://carddav.example:8443');assert.equal(typedOrigin('HTTPS://One.example/'),'https://one.example');
 for(const v of ['','  ',null,'http://carddav.example','ftp://carddav.example','javascript:alert(1)','user:pass@carddav.example','carddav.example/path','localhost:1/x','127.0.0.1','//carddav.example'])assert.throws(()=>typedOrigin(v),undefined,String(v));
});

test('refusals explain what to check without exposing the request',async()=>{
 const old=globalThis.fetch,a=new Dav('https://one.example','fixture','synthetic');
 try{for(const [status,want] of [[401,/Check credentials/],[403,/server address is the one/],[500,/\(500\)/]]){globalThis.fetch=async()=>({ok:false,status});await assert.rejects(()=>a.req('PROPFIND','/fixture/','x'),e=>want.test(e.message)&&!/synthetic|fixture/.test(e.message));}}
 finally{globalThis.fetch=old;}
});

test('address books are always in the same order',()=>{
 const books=[['work','/3/'],['Élan','/5/'],['Book 10','/2/'],['book 2','/1/'],['Work','/4/']].map(([name,href])=>({name,href}));
 for(const list of [books,[...books].reverse()])assert.deepEqual([...list].sort(byName).map(b=>b.href),['/1/','/2/','/5/','/3/','/4/']);
});
