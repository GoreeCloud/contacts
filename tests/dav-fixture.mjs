// A pretend GoreeCloud DAV behind a pretend gateway, with invented people. Nothing leaves this computer.
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../web/dist/',import.meta.url));
const xml=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
export const card=(uid,name,...lines)=>['BEGIN:VCARD','VERSION:3.0','UID:'+uid,'FN:'+name,'N:'+name.split(' ').at(-1)+';'+name.split(' ').slice(0,-1).join(' ')+';;;',...lines,'END:VCARD',''].join('\r\n');
export const DAV={origin:'https://dav.example.com',user:'owen',password:'invented-two'};
export async function start(){
 const state={...DAV,revision:0,requests:[],down:false,slow:0,fail:null,says:null,worker:null,cards:new Map(),books:[['/owen/home/','Home',true],['/owen/school/','School',true],['/owen/anna~club/','Swim club',false]]};
 state.put=(href,raw)=>state.cards.set(href,{raw,tag:'"r'+ ++state.revision+'"'});
 const tel=(n,t='CELL')=>'TEL;TYPE='+t+':(312) 555-'+n,mail=m=>'EMAIL;TYPE=HOME:'+m+'@example.com';
 const D=(uid,name,...l)=>state.put('/owen/home/'+uid+'.vcf',card(uid,name,...l));
 D('amara','Amara Cole',tel('0104'),'X-GOREECLOUD-FAVORITE:TRUE');D('ben','Ben Okafor','EMAIL;TYPE=WORK:ben@example.com','ORG:Okafor Studio','TITLE:Architect',tel('0122'));D('dana','Dana Whit',tel('0131'));D('elise','Elise Hart',tel('0126'));D('finn','Finn Archer',tel('0163'));
 D('june','Grandma June',tel('0110'),'X-GOREECLOUD-FAVORITE:TRUE');D('hugo','Hugo Lind',tel('0118'));D('iris','Iris Vance',mail('iris'));D('leo','Leo Marsh',tel('0175'));D('mia','Mia Rowe',tel('0148'));
 D('nora','Nora Field','TEL;TYPE=CELL,PREF:(312) 555-0142',tel('0157','WORK'),mail('nora'),'ADR;TYPE=HOME:;;12 Sample Street;Springfield;;;','BDAY:1980-03-08','TITLE:Music teacher','ORG:Lincoln School','NOTE:Lessons on Tuesdays after 4');
 D('omar','Omar Reyes',tel('0190'));D('theo','Theo Banks',mail('theo'));
 D('family','Family','X-ADDRESSBOOKSERVER-KIND:group','X-ADDRESSBOOKSERVER-MEMBER:urn:uuid:nora','X-ADDRESSBOOKSERVER-MEMBER:urn:uuid:june','X-ADDRESSBOOKSERVER-MEMBER:urn:uuid:mia');
 state.put('/owen/school/tess.vcf',card('tess','Tess Young',tel('0181')));state.put('/owen/anna~club/coach.vcf',card('coach','Vera Coach',tel('0177')));
 const answer=(href,props)=>'<d:response><d:href>'+href+'</d:href><d:propstat><d:prop>'+props+'</d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>',multi=s=>'<d:multistatus xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:carddav">'+s+'</d:multistatus>';
 const server=http.createServer(async(req,res)=>{try{
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
  if(req.url==='/server.json'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify({server:DAV.origin}));return;}
  if(!req.url.startsWith('/dav/')){const p=req.url==='/'?'index.html':req.url.slice(1);if(!/^[a-zA-Z0-9_.\/-]+$/.test(p)||p.split('/').includes('..')){res.writeHead(404).end();return;}const bytes=await fs.readFile(path.join(root,p));res.setHeader('Content-Type',{'.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml','.png':'image/png','.ico':'image/x-icon','.webmanifest':'application/manifest+json'}[path.extname(p)]||'text/html');res.end(p==='sw.js'&&state.worker?state.worker(bytes.toString()):bytes);return;}
  const href=req.url.slice(4);let body='';for await(const chunk of req)body+=chunk;
  if(req.headers['x-gc-dav-origin']!==DAV.origin){res.writeHead(403).end();return;}
  const s=state;state.requests.push([req.method,href]);
  if(s.slow)await new Promise(r=>setTimeout(r,s.slow));
  if(s.down){res.writeHead(502).end();return;}
  if(req.headers.authorization!=='Basic '+Buffer.from(s.user+':'+s.password).toString('base64')){res.writeHead(401).end();return;}
  if(req.method==='PROPFIND'&&!s.books.some(([h])=>h===href)){res.writeHead(207,{'Content-Type':'application/xml'}).end(multi(s.books.map(([h,title,writable])=>answer(h,'<d:resourcetype><d:collection/><c:addressbook/></d:resourcetype><d:displayname>'+title+'</d:displayname><d:current-user-privilege-set><d:privilege><d:read/></d:privilege>'+(writable?'<d:privilege><d:write/></d:privilege>':'')+'</d:current-user-privilege-set>')).join('')));return;}
  const book=s.books.find(([h])=>href.startsWith(h));
  if(!book){res.writeHead(403).end();return;}
  const kept=[...s.cards].filter(([h])=>h.startsWith(href));
  if(req.method==='PROPFIND'){res.writeHead(207,{'Content-Type':'application/xml'}).end(multi(answer(href,'<d:resourcetype><d:collection/><c:addressbook/></d:resourcetype>')+kept.map(([h,c])=>answer(h,'<d:resourcetype/><d:getetag>'+c.tag+'</d:getetag><d:getcontentlength>'+Buffer.byteLength(c.raw)+'</d:getcontentlength>')).join('')));return;}
  if(req.method==='REPORT'){const asked=[...body.matchAll(/<d:href>([^<]+)<\/d:href>/g)].map(m=>m[1]);res.writeHead(207,{'Content-Type':'application/xml'}).end(multi(kept.filter(([h])=>asked.includes(h)).map(([h,c])=>answer(h,'<d:getetag>'+c.tag+'</d:getetag><c:address-data>'+xml(c.raw)+'</c:address-data>')).join('')));return;}
  if(!book[2]||s.fail?.(req.method,href,body)){res.writeHead(book[2]?503:403).end();return;}
  if(s.says&&body.includes('FN:'+s.says.name)){res.writeHead(s.says.status).end();return;}
  const old=s.cards.get(href);
  if(old?req.headers['if-match']!==old.tag:req.headers['if-none-match']!=='*'){res.writeHead(412).end();return;}
  if(req.method==='PUT')state.put(href,body);else if(req.method==='DELETE')s.cards.delete(href);else{res.writeHead(405).end();return;}
  res.writeHead(old?204:201).end();
 }catch{res.writeHead(500).end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 const port=server.address().port,quit=()=>new Promise(r=>{server.close(r);server.closeAllConnections();});
 // gone and here: the whole way to Contacts is cut, not only to DAV. A page then really has nothing but what it kept.
 return {state,origin:'http://127.0.0.1:'+port,stop:quit,gone:quit,here:()=>new Promise(r=>server.listen(port,'127.0.0.1',r))};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){const {origin}=await start();console.log(origin);}
