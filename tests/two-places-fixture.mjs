// Two pretend contacts servers behind one pretend gateway, with invented people. Nothing leaves this computer.
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../web/dist/',import.meta.url));
const xml=s=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
export const LINK='X-GOREECLOUD-LINK:',ids=n=>'0f8fad5b-d9cb-469f-a165-7086772895'+String(n).padStart(2,'0');
export const card=(uid,name,...lines)=>['BEGIN:VCARD','VERSION:3.0','UID:'+uid,'FN:'+name,'N:'+name.split(' ').at(-1)+';'+name.split(' ').slice(0,-1).join(' ')+';;;',...lines,'END:VCARD',''].join('\r\n');
export const PLACES={radicale:{origin:'https://radicale.example.com',user:'owen',password:'invented-one'},dav:{origin:'https://dav.example.com',user:'owen',password:'invented-two'}};
export async function start(){
 const state={revision:0,places:['radicale','dav'],requests:[]};
 for(const [name,p] of Object.entries(PLACES))state[name]={...p,down:false,fail:null,cards:new Map(),books:[]};
 state.radicale.books=[['/owen/family/','Family book',true],['/owen/work/','Work',true]];
 state.dav.books=[['/owen/home/','Home',true],['/owen/school/','School',true],['/owen/anna~club/','Swim club',false]];
 state.put=(place,href,raw)=>state[place].cards.set(href,{raw,tag:'"r'+ ++state.revision+'"'});
 const tel=(n,t='CELL')=>'TEL;TYPE='+t+':(312) 555-'+n,mail=m=>'EMAIL;TYPE=HOME:'+m+'@example.com';
 const D=(uid,name,...l)=>state.put('dav','/owen/home/'+uid+'.vcf',card(uid,name,...l)),R=(uid,name,...l)=>state.put('radicale','/owen/family/'+uid+'.vcf',card(uid,name,...l));
 D('amara','Amara Cole',tel('0104'),'X-GOREECLOUD-FAVORITE:TRUE');R('ben','Ben Okafor','EMAIL;TYPE=WORK:ben@example.com','ORG:Okafor Studio','TITLE:Architect',tel('0122'));
 D('dana','Dana Whit',tel('0131'),LINK+ids(1));R('dana-r','Dana Whit',tel('0131'),LINK+ids(1));
 D('elise','Elise Hart',tel('0126'));R('elise-r','E. Hart',tel('0126','HOME'));R('finn','Finn Archer',tel('0163'));
 D('june','Grandma June',tel('0110'),LINK+ids(2),'X-GOREECLOUD-FAVORITE:TRUE');R('june-r','Grandma June',tel('0110'),LINK+ids(2),'X-GOREECLOUD-FAVORITE:TRUE');
 D('hugo','Hugo Lind',tel('0118'));R('iris','Iris Vance',mail('iris'));D('leo','Leo Marsh',tel('0175'));D('mia','Mia Rowe',tel('0148'));R('mia-r','Mia Rowe',mail('mia'));
 const address='ADR;TYPE=HOME:;;12 Sample Street;Springfield;;;';
 D('nora','Nora Field','TEL;TYPE=CELL,PREF:(312) 555-0142',mail('nora'),address,'BDAY:1980-03-08','TITLE:Music teacher','ORG:Lincoln School','NOTE:Lessons on Tuesdays after 4',LINK+ids(3));
 R('nora-r','Nora Field','TEL;TYPE=CELL,PREF:312-555-0142',tel('0157','WORK'),mail('Nora'),address,'TITLE:Teacher','ORG:Lincoln School','NOTE:Lessons on Tuesdays after 4',LINK+ids(3));
 R('omar','Omar Reyes',tel('0190'));D('theo','Theo Banks',mail('theo'));R('theo-r','Theodore Banks',mail('THEO'));
 D('family','Family','X-ADDRESSBOOKSERVER-KIND:group','X-ADDRESSBOOKSERVER-MEMBER:urn:uuid:nora','X-ADDRESSBOOKSERVER-MEMBER:urn:uuid:june','X-ADDRESSBOOKSERVER-MEMBER:urn:uuid:mia');
 state.put('dav','/owen/anna~club/coach.vcf',card('coach','Vera Coach',tel('0177')));
 const answer=(href,props)=>'<d:response><d:href>'+href+'</d:href><d:propstat><d:prop>'+props+'</d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>',multi=s=>'<d:multistatus xmlns:d="DAV:" xmlns:c="urn:ietf:params:xml:ns:carddav">'+s+'</d:multistatus>';
 const server=http.createServer(async(req,res)=>{try{
  res.setHeader('Cache-Control','no-store');
  res.setHeader('Content-Security-Policy',"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' blob:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
  if(req.url==='/server.json'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify({server:PLACES.radicale.origin,places:state.places.map(place=>({place,server:PLACES[place].origin}))}));return;}
  if(!req.url.startsWith('/dav/')){const p=req.url==='/'?'index.html':req.url.slice(1);if(!/^[a-zA-Z0-9_.\/-]+$/.test(p)||p.split('/').includes('..')){res.writeHead(404).end();return;}const bytes=await fs.readFile(path.join(root,p));res.setHeader('Content-Type',{'.js':'text/javascript','.css':'text/css','.svg':'image/svg+xml'}[path.extname(p)]||'text/html');res.end(bytes);return;}
  const name=Object.keys(PLACES).find(p=>PLACES[p].origin===req.headers['x-gc-dav-origin']),href=req.url.slice(4);let body='';for await(const chunk of req)body+=chunk;
  if(!name){res.writeHead(403).end();return;}
  const s=state[name];state.requests.push([name,req.method,href,Buffer.from((req.headers.authorization||'').replace(/^Basic /,''),'base64').toString()]);
  if(s.down){res.writeHead(502).end();return;}
  if(req.headers.authorization!=='Basic '+Buffer.from(s.user+':'+s.password).toString('base64')){res.writeHead(401).end();return;}
  if(req.method==='PROPFIND'&&!s.books.some(([h])=>h===href)){res.writeHead(207,{'Content-Type':'application/xml'}).end(multi(s.books.map(([h,title,writable])=>answer(h,'<d:resourcetype><d:collection/><c:addressbook/></d:resourcetype><d:displayname>'+title+'</d:displayname><d:current-user-privilege-set><d:privilege><d:read/></d:privilege>'+(writable?'<d:privilege><d:write/></d:privilege>':'')+'</d:current-user-privilege-set>')).join('')));return;}
  const book=s.books.find(([h])=>href.startsWith(h));
  if(!book){res.writeHead(403).end();return;}
  const kept=[...s.cards].filter(([h])=>h.startsWith(href));
  if(req.method==='PROPFIND'){res.writeHead(207,{'Content-Type':'application/xml'}).end(multi(answer(href,'<d:resourcetype><d:collection/><c:addressbook/></d:resourcetype>')+kept.map(([h,c])=>answer(h,'<d:resourcetype/><d:getetag>'+c.tag+'</d:getetag><d:getcontentlength>'+Buffer.byteLength(c.raw)+'</d:getcontentlength>')).join('')));return;}
  if(req.method==='REPORT'){const asked=[...body.matchAll(/<d:href>([^<]+)<\/d:href>/g)].map(m=>m[1]);res.writeHead(207,{'Content-Type':'application/xml'}).end(multi(kept.filter(([h])=>asked.includes(h)).map(([h,c])=>answer(h,'<d:getetag>'+c.tag+'</d:getetag><c:address-data>'+xml(c.raw)+'</c:address-data>')).join('')));return;}
  if(!book[2]||s.fail?.(req.method,href,body)){res.writeHead(book[2]?503:403).end();return;}
  const old=s.cards.get(href);
  if(old?req.headers['if-match']!==old.tag:req.headers['if-none-match']!=='*'){res.writeHead(412).end();return;}
  if(req.method==='PUT')state.put(name,href,body);else if(req.method==='DELETE')s.cards.delete(href);else{res.writeHead(405).end();return;}
  res.writeHead(old?204:201).end();
 }catch{res.writeHead(500).end();}});
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 return {state,origin:'http://127.0.0.1:'+server.address().port,stop:()=>new Promise(r=>server.close(r))};
}
if(process.argv[1]===fileURLToPath(import.meta.url)){const {origin}=await start();console.log(origin);}
