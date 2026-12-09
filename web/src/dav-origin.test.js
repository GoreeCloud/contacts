import test from 'node:test';
import assert from 'node:assert/strict';
import {Dav,configuredOrigin} from './dav.js';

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
