// Contacts from two servers in one list: who is kept where, who is linked, and what differs. No DOM, no network, no storage.
// A card is what dav.js returns, with "place" added: "radicale" or "dav". Two servers may use the same address, so only place and address together name a card.
import {unfold,key,values,fold,labeledRows,makeCard,nameParts,parse} from "./cards.js";
import {directory,duplicatePaths,inOrder,phoneKey,normalized} from "./directory.js";
import {typeLabel} from "./labeled.js";
import {facts,formatAddress,groupsOf} from "./person.js";

export const PLACES={dav:"DAV",radicale:"Radicale"},ORDER=["dav","radicale"];
export const cardId=c=>c.place+":"+c.href;
export const bookOf=c=>c.href.slice(0,c.href.lastIndexOf("/")+1);
const LINK="X-GOREECLOUD-LINK",APART="X-GOREECLOUD-APART";
const ID=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

// The link is one line in both cards, so every GoreeCloud app that reads them sees it. Other apps ignore lines that they do not know.
export const linkId=c=>{const v=values(c.raw,LINK);return v.length===1&&ID.test(v[0])?v[0]:null;};
function withLines(raw,name,lines){
 const kept=unfold(raw).filter(l=>key(l)!==name),end=kept.pop();
 if(end?.toUpperCase()!=="END:VCARD")throw Error("Unsupported card.");
 return [...kept,...lines.map(v=>name+":"+v),end].map(fold).join("\r\n")+"\r\n";
}
const linkable=c=>!!c&&!c.group&&!c.trashed&&!!c.uid&&!!c.href&&!!c.etag&&ORDER.includes(c.place);
export function linkedRaw(card,id){if(!linkable(card)||!ID.test(id))throw Error("This contact can't be linked.");return withLines(card.raw,LINK,[id]);}
export const unlinkedRaw=card=>withLines(card.raw,LINK,[]);
const apart=c=>values(c.raw,APART);
// "Keep apart" is remembered in one of the two cards, by the identifier of the other. At most fifty, so that a card can't grow without end.
export function apartRaw(card,other){
 if(!linkable(card)||!linkable(other)||card.place===other.place||/[\r\n]/.test(other.uid)||other.uid.length>200)throw Error("This contact can't be marked.");
 return withLines(card.raw,APART,[...new Set([...apart(card).map(v=>v.replace(/[\r\n]/g,"")),other.uid])].slice(-50).map(v=>v.replace(/\\/g,"\\\\").replace(/;/g,"\\;").replace(/,/g,"\\,")));
}

// One entry for each person. Two cards become one only when both carry the same link, they are in different places, and no third card carries it too.
// A doubt never hides anybody: then every card stands on its own.
export function people(cards){
 const byLink=new Map();
 for(const c of cards)if(linkable(c)){const id=linkId(c);if(id)byLink.set(id,[...(byLink.get(id)||[]),c]);}
 const partner=new Map();
 for(const pair of byLink.values())if(pair.length===2&&pair[0].place!==pair[1].place){partner.set(pair[0],pair[1]);partner.set(pair[1],pair[0]);}
 return cards.flatMap(c=>{
  const other=partner.get(c);
  if(!other)return [{id:cardId(c),main:c,cards:[c],places:[c.place],linked:false}];
  if(ORDER.indexOf(c.place)>ORDER.indexOf(other.place))return [];
  return [{id:cardId(c),main:c,cards:[c,other],places:[c.place,other.place],linked:true}];
 });
}
export const inPlace=(person,show)=>show==="all"||(show==="both"?person.linked:person.places.includes(show));
export const placeLabel=person=>person.linked?"In DAV and Radicale":"In "+PLACES[person.main.place];

// Values that say the same in two spellings count as the same: a phone number with or without spaces, an email in capitals.
const mail=v=>v.trim().replace(/^mailto:/i,"").toLowerCase();
const same={
 phone:v=>phoneKey(v)||v.trim(),email:mail,
 website:v=>v.trim().replace(/\/$/,""),
 address:a=>JSON.stringify([a.type,...a.parts.map(p=>p.trim())]),
 relationship:r=>JSON.stringify([r.type,r.name.trim()])
};
const LISTS=[
 ["phone",c=>labeledRows(c,"TEL").filter(r=>r.value.trim()).map(r=>({same:same.phone(r.value),shown:r.value.trim(),label:typeLabel(r.type)+" phone",item:r}))],
 ["email",c=>labeledRows(c,"EMAIL").filter(r=>r.value.trim()).map(r=>({same:same.email(r.value),shown:r.value.trim(),label:typeLabel(r.type)+" email",item:r}))],
 ["website",c=>c.websites.filter(v=>v.trim()).map(v=>({same:same.website(v),shown:v.trim(),label:"Website",item:v}))],
 ["address",c=>c.addresses.map(a=>({same:same.address(a),shown:formatAddress(a.parts),label:"Address",item:a}))],
 ["relationship",c=>c.relationships.map(r=>({same:same.relationship(r),shown:r.name,label:"Relationship",item:r}))]
];
const SINGLE=[["name","Name"],["nickname","Nickname"],["title","Job title"],["org","Organization"],["birthday","Birthday"],["anniversary","Anniversary"],["note","Note"]];
const photo=c=>unfold(c.raw).filter(l=>key(l)==="PHOTO").map(l=>l.slice(l.indexOf(":")+1)).join("\n");

// What the two cards of a linked person do not have in common.
// "missing": only one place has it, and it can be copied. "choose": both have something else, and one of them can be taken for both.
export function differences(person){
 if(!person.linked)return [];
 const [a,b]=person.cards,found=[];
 for(const [field,label] of SINGLE){
  const x=(a[field]||"").trim(),y=(b[field]||"").trim();if(x===y)continue;
  found.push({id:field,field,label,kind:x&&y?"choose":"missing",[a.place]:x,[b.place]:y,from:x&&y?null:x?a.place:b.place});
 }
 for(const [field,read] of LISTS){
  const x=read(a),y=read(b);
  for(const [mine,theirs,has,lacks] of [[x,y,a,b],[y,x,b,a]]){
   const known=new Set(theirs.map(v=>v.same));
   for(const v of mine)if(!known.has(v.same)){known.add(v.same);found.push({id:field+":"+v.same,field,label:v.label,kind:"missing",[has.place]:v.shown,[lacks.place]:"",from:has.place,item:v.item});}
  }
 }
 const p=photo(a),q=photo(b);
 if(p!==q)found.push({id:"photo",field:"photo",label:"Photo",kind:p&&q?"choose":"missing",[a.place]:p?"Has a photo":"",[b.place]:q?"Has a photo":"",from:p&&q?null:p?a.place:b.place});
 return found;
}
// Only the values that one place has alone, for the marks beside them.
export const onlyIn=(person,field,value)=>{
 const d=differences(person).find(d=>d.kind==="missing"&&d.field===field&&(!same[field]||d.id===field+":"+same[field](value)));return d?d.from:null;
};

const plainRow=(r,rows)=>({value:r.value,type:r.editable===false?"":r.type,source:null,editable:true,preferred:!!r.preferred&&!rows.some(x=>x.preferred&&x.value.trim())});
// Turns the choices of the compare page into at most one new card for each place. choices: {difference id: place whose value is taken}.
export function settle(person,choices){
 const diffs=new Map(differences(person).map(d=>[d.id,d])),next=new Map();
 for(const [id,from] of Object.entries(choices)){
  const d=diffs.get(id);if(!d||!person.places.includes(from)||d.kind==="missing"&&from!==d.from)throw Error("The contact changed. Compare again.");
  const source=person.cards.find(c=>c.place===from),target=person.cards.find(c=>c.place!==from),draft=next.get(target)||{...target};
  if(d.field==="photo"){
   const line=unfold(source.raw).filter(l=>key(l)==="PHOTO");
   if(line.length!==1||values(source.raw,"VERSION")[0]!==values(target.raw,"VERSION")[0])throw Error("This photo can't be copied. Choose it again in the editor.");
   draft.photoLine=line;
  }else if(d.field==="phone"||d.field==="email"){
   const k=d.field==="phone"?"TEL":"EMAIL",rows=labeledRows(draft,k);draft[d.field+"Edits"]=[...rows,plainRow(d.item,rows)];
  }else if(d.field==="website")draft.websites=[...draft.websites,d.item];
  else if(d.field==="address")draft.addresses=[...draft.addresses,{...d.item,source:null}];
  else if(d.field==="relationship")draft.relationships=[...draft.relationships,{...d.item,source:null}];
  else draft[d.field]=source[d.field];
  next.set(target,draft);
 }
 return [...next].map(([old,draft])=>{const {photoLine,...data}=draft;let raw=makeCard(data,old);if(photoLine){const kept=unfold(raw).filter(l=>key(l)!=="PHOTO"),end=kept.pop();raw=[...kept,...photoLine,end].map(fold).join("\r\n")+"\r\n";}return {old,raw};});
}

// An edit was made on one card of a linked person. The same change for the other card: only what was changed, nothing else that differs.
export function carryOver(before,after,other){
 const next={...other};
 for(const [field] of [...SINGLE,["favorite"],["archived"]])if(after[field]!==undefined&&after[field]!==before[field])next[field]=after[field];
 for(const [field,k] of [["phone","TEL"],["email","EMAIL"]]){
  if(!after[field+"Edits"])continue;
  const eq=same[field],was=labeledRows(before,k),edits=after[field+"Edits"];let rows=labeledRows(other,k).map(r=>({...r}));
  for(const old of was){
   const now=edits.find(r=>r.source===old.source),at=rows.findIndex(r=>r.editable&&eq(r.value)===eq(old.value));
   if(!now||!now.value.trim()){if(at>=0)rows.splice(at,1);continue;}
   if(now.value===old.value&&now.type===old.type&&!!now.preferred===!!old.preferred)continue;
   if(at>=0)rows[at]={...rows[at],value:now.value,type:now.type,preferred:!!now.preferred};else if(now.editable)rows.push({...now,source:null});
  }
  for(const now of edits)if(now.source==null&&now.value.trim()&&!rows.some(r=>eq(r.value)===eq(now.value)))rows.push({...now,source:null});
  // One preferred value at most. The one that was just chosen wins.
  const chosen=edits.find(r=>r.preferred&&!was.some(o=>o.source===r.source&&o.preferred));
  if(chosen)rows=rows.map(r=>({...r,preferred:r.editable?eq(r.value)===eq(chosen.value):r.preferred}));
  if(JSON.stringify(rows)!==JSON.stringify(labeledRows(other,k)))next[field+"Edits"]=rows;
 }
 for(const [field,list] of [["website","websites"],["address","addresses"],["relationship","relationships"]]){
  if(!after[list])continue;
  const eq=same[field],was=before[list].map(eq),now=after[list].filter(v=>field!=="website"||v.trim());
  const gone=was.filter(v=>!now.some(x=>eq(x)===v)),added=now.filter(v=>!was.includes(eq(v)));
  if(!gone.length&&!added.length)continue;
  const kept=other[list].filter(v=>!gone.includes(eq(v)));
  next[list]=[...kept,...added.filter(v=>!kept.some(x=>eq(x)===eq(v))).map(v=>field==="website"?v:{...v,source:null})];
 }
 if(after.photoEdit!==undefined)next.photoEdit=after.photoEdit;
 if(after.nameEdit&&nameParts(other))next.nameEdit=after.nameEdit;
 return next;
}

// Pairs that may be the same person. Only suggestions: nothing is linked without a yes. Everybody is in one pair at most, the most likely one.
export const REASONS=["Same phone number","Same email","Same name only"];
export function suggestions(cards){
 const free=cards.filter(c=>linkable(c)&&!c.archived),taken=new Set(people(cards).filter(p=>p.linked).flatMap(p=>p.cards)),pairs=[];
 const left=free.filter(c=>c.place==="dav"&&!taken.has(c)),right=free.filter(c=>c.place==="radicale"&&!taken.has(c));
 const index=(list,read)=>{const m=new Map();for(const c of list)for(const v of new Set(read(c)))if(v)m.set(v,[...(m.get(v)||[]),c]);return m;};
 const reads=[c=>c.phone.map(phoneKey),c=>c.email.map(mail).filter(v=>/^[^\s@]+@[^\s@]+$/.test(v)),c=>[c.name==="(Unnamed)"?"":normalized(c.name)]];
 reads.forEach((read,rank)=>{
  const known=index(right,read);
  for(const c of left)for(const v of new Set(read(c)))for(const o of known.get(v)||[])if(!apart(c).includes(o.uid)&&!apart(o).includes(c.uid))pairs.push({dav:c,radicale:o,rank,score:(rank<2?2-rank:0)*2+(normalized(c.name)===normalized(o.name)?3:0)});
 });
 const used=new Set();
 return pairs.sort((x,y)=>y.score-x.score||x.rank-y.rank||cardId(x.dav).localeCompare(cardId(y.dav))||cardId(x.radicale).localeCompare(cardId(y.radicale))).filter(p=>{if(used.has(p.dav)||used.has(p.radicale))return false;used.add(p.dav);used.add(p.radicale);return true;})
  .map(({dav,radicale,rank})=>({id:cardId(dav)+"|"+cardId(radicale),dav,radicale,reason:rank<2&&normalized(dav.name)===normalized(radicale.name)?["Same name and number","Same name and email"][rank]:REASONS[rank]}));
}

// A copy keeps every line, including properties the app does not understand.
// Confirmation is deliberately conservative: allow folding and property order,
// not a changed value, lost duplicate, or server rewrite of an opaque property.
export function copyRaw(card){if(!linkable(card))throw Error("This contact can't be copied.");return withLines(withLines(card.raw,LINK,[]),APART,[]);}
export function arrived(raw,fresh){
 const want=parse(raw),got=fresh.filter(c=>!c.group&&c.uid===want.uid);
 if(got.length!==1||typeof got[0].raw!=="string")return null;
 const [a,b]=[{...want,place:"dav"},{...got[0],place:"radicale"}];
 const sameLines=JSON.stringify(unfold(raw).sort())===JSON.stringify(unfold(b.raw).sort());
 return !sameLines||differences({linked:true,places:["dav","radicale"],cards:[a,b]}).length||want.favorite!==b.favorite||want.archived!==b.archived||b.trashed?null:got[0];
}

// The list on the screen: one entry for each person, or for each group. Each place is searched on its own, because two servers may use the same address.
// A linked person is found by what either card says.
export function listing(cards,{scope="all",show="all",query="",mode="any",sort="name"}={}){
 const group=scope.startsWith("g:")&&cards.find(c=>c.group&&"g:"+cardId(c)===scope);
 const pool=scope.startsWith("g:")?cards.filter(c=>group&&!c.group&&c.place===group.place&&bookOf(c)===bookOf(group)&&group.members.includes(c.uid)):cards;
 const found=new Set(ORDER.flatMap(place=>directory(pool.filter(c=>c.place===place),{query,mode,sort,scope:scope.startsWith("g:")?"all":scope})));
 const entries=scope==="groups"?cards.filter(c=>c.group).map(c=>({id:cardId(c),main:c,cards:[c],places:[c.place],linked:false})):people(cards.filter(c=>!c.group));
 const order=inOrder(sort);
 return entries.filter(p=>inPlace(p,show)&&p.cards.some(c=>found.has(c))).sort((a,b)=>order(a.main,b.main)||a.id.localeCompare(b.id));
}
export const duplicateCount=cards=>ORDER.reduce((n,place)=>n+duplicatePaths(cards.filter(c=>c.place===place)).size,0);

// What the page of a person shows. For a linked person that is everything from both cards, and "only" names the place that has a detail alone.
const sameFact=r=>r.copy+":"+(r.copy==="phone number"?same.phone(r.value):r.copy==="email address"?mail(r.value):r.value.trim());
export function personFacts(person,locale){
 const [a,b]=person.cards.map(c=>facts(c,locale));
 if(!b)return a;
 const has=rows=>new Set(rows.map(sameFact)),mine=has(a),theirs=has(b),single=["birthday","anniversary"];
 const chosen=new Set(differences(person).filter(d=>d.kind==="choose").map(d=>d.field));
 const mark=(rows,other,place)=>rows.map(r=>({...r,only:other.has(sameFact(r))||chosen.has(r.copy)?null:place}));
 const rows=[...mark(a,theirs,person.cards[0].place),...mark(b.filter(r=>!mine.has(sameFact(r))&&!(single.includes(r.copy)&&chosen.has(r.copy))),mine,person.cards[1].place)];
 // Kinds stay together: first all phone numbers, then all emails, and so on.
 const kinds=[...new Set([...a,...b].map(r=>r.icon))];
 return rows.map((r,i)=>[r,i]).sort(([x,i],[y,j])=>kinds.indexOf(x.icon)-kinds.indexOf(y.icon)||i-j).map(([r])=>r);
}
export const personGroups=(person,groups)=>person.cards.flatMap(c=>groupsOf(c,groups.filter(g=>g.place===c.place&&bookOf(g)===bookOf(c))));
