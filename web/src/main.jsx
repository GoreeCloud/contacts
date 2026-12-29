import {transferPlan,verifyTransfer,verifyDestination} from "./transfer.js";
import {MANAGE_LIMIT,manageActions,manageEligible,availableActions,managePlan,executeManage,manageSummary} from "./bulk-manage.js";
import {groupPlan} from "./group-membership.js";
import {initialRead,startRead,finishRead,failRead,readLabel,shortRead,autoDue} from "./read-status.js";
import React,{useState as S,useEffect,useRef} from "react";
import {createRoot} from "react-dom/client";
import {Dav,NotAnswering,RevisionConflict,typedOrigin,knownPlaces,byName} from "./dav.js";
import {makeCard,values,primaryLine} from "./cards.js";
import {exportBook,encryptedBook} from "./export.js";
import {unlockBackup,MAX_FILE,withinRecoveryLimits} from "./backup-recovery.js";
import {previewGroups} from "./group-recovery.js";
import {sections,sectionStarts,sectionLabel} from "./directory.js";
import {readCard,IMPORT_LIMIT} from "./import.js";
import {readBatch,BULK_LIMIT,planBatch,batchSummary,outcome} from "./bulk.js";
import {shareCard,shareDefaults} from "./share.js";
import {selectPhoto} from "./photo.js";
import {tint} from "./person.js";
import {PLACES,ORDER,cardId,bookOf,people,inPlace,listing,duplicateCount,settle,carryOver,linkedRaw,unlinkedRaw,apartRaw,copyRaw,arrived} from "./places.js";
import {Avatar,Icon,IconButton,Menu,Question} from "./ui.jsx";
import {PersonView} from "./person.jsx";
import {Editor,Switch} from "./editor.jsx";
import {About,BackupPanel,BatchPreview,ImportPreview,ManagePanel,RecoveryPanel,TrashedContact} from "./panels.jsx";
import {Compare,KeptIn,LetterStrip,LetterTabs,Mark,Marks,MoveSheet,PlacesSettings,SamePerson,SaveIn,ShowSheet,SignInForm} from "./places.jsx";
import "./style.css";
const NOTHING={books:[],cards:[],read:initialRead()},TITLES={all:"Everyone",favorites:"Favorites",archive:"Archived",trash:"Trash",groups:"Groups"};
const PAGES=[["places","Where contacts are kept","contacts"],["look","Look","palette"],["same","Same person twice","link"],["files","Backup and files","archive"],["privacy","Privacy","lock"],["ai","AI","sparkle"],["help","Help and problem reports","circle-question"]];
const list=names=>names.length<2?names.join(""):names.slice(0,-1).join(", ")+" and "+names.at(-1);
const phone=()=>window.matchMedia("(max-width: 719px)").matches;
function saveFile(parts,type,name){const url=URL.createObjectURL(new Blob(parts,{type})),a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function App(){
 // The servers that the gateway names: undefined while asking, null when it does not say, and then the person types the address.
 const [known,Known]=S(undefined);
 useEffect(()=>{knownPlaces().then(k=>Known(k&&k.sort((a,b)=>ORDER.indexOf(a.place)-ORDER.indexOf(b.place))));},[]);
 // links: the servers somebody is signed in to. data: what was read from each. The reference always holds the newest, also in the middle of a task.
 const [links,Links]=S([]),[data,Data]=S({}),store=useRef({});
 function keep(place,next){store.current={...store.current};if(next)store.current[place]=next;else delete store.current[place];Data(store.current);}
 const [hidden,Hidden]=S([]),[newIn,NewIn]=S("radicale"),[marking,Marking]=S("two"),[show,Show]=S("all"),[fileBook,FileBook]=S(""),[where,Where]=S({place:"",books:{}});
 const [search,Q]=S(""),[filter,F]=S("all"),[edit,E]=S(null),[draft,D]=S(null),[msg,M]=S(""),[busy,U]=S(false),[newBook,N]=S("");
 const [autoRefresh,AutoRefresh]=S(false),[manage,Manage]=S(null),[chosen,Choose]=S(null),[moving,Moving]=S(null),[showing,Showing]=S(false),[comparing,Comparing]=S(false),[joining,Joining]=S(""),[fresh,Fresh]=S("");
 const inFlight=useRef(false);
 // One question at a time. The answer to an earlier one that is still open is no.
 const [question,SetQuestion]=S(null),passBack=useRef(false);
 const ask=q=>new Promise(done=>{question?.done(false);SetQuestion({...q,done});});
 function answer(ok){SetQuestion(null);question?.done(ok);}
 const [conflict,Conflict]=S(null);
 const [person,Person]=S(null),heading=useRef(null),opened=useRef(null),baseline=useRef("");
 const [settings,SetSettings]=S(false),[page,Page]=S(null),[theme,Theme]=S("auto"),[showPhotos,ShowPhotos]=S(true),[showDetails,ShowDetails]=S(true),[compact,Compact]=S(false);
 useEffect(()=>{document.documentElement.dataset.gcTheme=theme;return()=>{delete document.documentElement.dataset.gcTheme}},[theme]);
 const [mode,Mode]=S("any"),[sort,Sort]=S("name"),[incoming,I]=S(null),[batch,SetBatch]=S(null),[share,SetShare]=S(null);
 async function work(fn){if(inFlight.current)return;inFlight.current=true;U(true);M("");try{await fn()}catch(e){M(e.message||"Request failed. Refresh before retrying.")}finally{inFlight.current=false;U(false)}}

 // Reading. When a server fails, what was read from it before stays on the screen and can't be changed until it answers again.
 async function readPlace(link,only=null){
  const before=store.current[link.place]||NOTHING;keep(link.place,{...before,read:startRead(before.read,link.place)});
  try{
   const books=only?before.books:await link.client.books(),found=[];
   for(const b of only?books.filter(b=>only.includes(b.href)):books)found.push(...(await link.client.list(b.href)).map(c=>({...c,place:link.place,readOnly:!b.writable})));
   const kept=only?before.cards.filter(c=>!only.includes(bookOf(c))):[];
   keep(link.place,{books,cards:[...kept,...found],read:finishRead(store.current[link.place].read,Date.now())});
  }catch(e){keep(link.place,{...before,away:e instanceof NotAnswering,read:failRead(store.current[link.place].read)});throw e;}
 }
 async function refresh(which=links){
  const failed=(await Promise.allSettled(which.map(l=>readPlace(l)))).filter(r=>r.status==="rejected");
  // With two servers the list itself says which one is silent.
  if(failed.length&&(links.length<2||failed.some(f=>!(f.reason instanceof NotAnswering))))throw failed[0].reason;
 }
 // After a change only the address books that it touched are read again.
 async function touch(targets){for(const link of links){const books=[...new Set(targets.filter(t=>t.place===link.place).map(t=>t.href.endsWith("/")?t.href:bookOf(t)))];if(books.length)await readPlace(link,books);}}
 const linkFor=place=>links.find(l=>l.place===place),clientOf=c=>{const l=linkFor(c.place);if(!l)throw Error("Sign in to "+PLACES[c.place]+" first.");return l.client;};
 const failed=place=>data[place]?.read.phase==="failed",silent=links.filter(l=>failed(l.place)).map(l=>l.place),usable=c=>!failed(c.place)&&!c.readOnly;
 const reads=links.map(l=>data[l.place]?.read||initialRead()),read=reads.find(r=>r.phase==="reading")||reads.find(r=>r.phase==="failed")||[...reads].sort((a,b)=>a.lastSuccess-b.lastSuccess)[0]||initialRead();
 useEffect(()=>{
   if(!autoRefresh||!links.length||busy||question||settings||draft||incoming||batch||manage||chosen||comparing||search||read.phase!=="ready")return;
   const tick=()=>{
     if(document.visibilityState!=="visible"||!document.hasFocus()||document.activeElement?.matches("input,textarea,select,[contenteditable=true]")||inFlight.current||!autoDue(read,Date.now()))return;
     work(()=>refresh());
   };
   const timer=setInterval(tick,5000);
   return()=>clearInterval(timer);
 },[autoRefresh,links,busy,!!question,settings,draft,incoming,batch,manage,chosen,comparing,search,read]);
 async function login(place,server,username,password,clear){await work(async()=>{
  const c=new Dav(known?server:typedOrigin(server),username,password);clear();const link={place:place||"radicale",client:c,user:username};
  const books=await c.books();keep(link.place,{...NOTHING,books});Links(l=>[...l.filter(x=>x.place!==link.place),link].sort((a,b)=>ORDER.indexOf(a.place)-ORDER.indexOf(b.place)));await readPlace(link);
 });}

 // Everybody from every address book that is shown.
 const cards=links.flatMap(l=>(data[l.place]?.cards||[]).filter(c=>!hidden.includes(c.place+":"+bookOf(c))));
 const contacts=cards.filter(x=>!x.group),groups=cards.filter(x=>x.group),everyone=people(contacts),two=links.length>1,marks=marking==="always"||marking==="two"&&two;
 const books=Object.fromEntries(ORDER.map(p=>[p,data[p]?.books||[]])),writable=Object.fromEntries(ORDER.map(p=>[p,failed(p)?[]:books[p].filter(b=>b.writable)]));
 const nameOf=c=>books[c.place].find(b=>b.href===bookOf(c))?.name||"";
 // Every address book as one choice. The name of the server is added only when there are two.
 const choices=[...ORDER].reverse().flatMap(p=>books[p].map(b=>({...b,place:p,id:p+":"+b.href,label:two?PLACES[p]+" · "+b.name:b.name}))),open=choices.filter(b=>writable[b.place].includes(b)||writable[b.place].some(w=>w.href===b.href));
 const usual=open.find(b=>b.place===newIn)||open[0],file=choices.find(b=>b.id===fileBook)||usual||choices[0];
 // The open person is found again after every read, by place and path or, for a contact just created here, by its identifier.
 const selected=person&&(everyone.find(p=>!p.main.trashed&&p.cards.some(c=>cardId(c)===person||c.uid===person))||groups.filter(g=>cardId(g)===person||g.uid===person).map(g=>({id:cardId(g),main:g,cards:[g],places:[g.place],linked:false}))[0])||null;
 // What is changed is a card on a server that answers. For a linked person the other card follows.
 const own=selected&&(selected.cards.find(usable)||selected.main);
 const locked=busy||!!draft||!!incoming||!!batch,editing=!!(draft||incoming||batch),pageOpen=editing||!!selected;
 const live=everyone.filter(p=>!p.main.trashed),current=live.filter(p=>p.cards.some(c=>!c.archived)),count={all:current.length,favorites:current.filter(p=>p.main.favorite).length,archive:live.filter(p=>p.cards.some(c=>c.archived)).length,trash:contacts.filter(c=>c.trashed).length,groups:groups.length};
 const inShow=Object.fromEntries(["all",...ORDER,"both"].map(s=>[s,current.filter(p=>inPlace(p,s)).length]));
 const group=groups.find(g=>"g:"+cardId(g)===filter),title=TITLES[filter]||group?.name||"Everyone";
 // Places that the bar on a phone does not list have their own way back.
 const parent=filter==="archive"||filter==="trash"?"all":filter.startsWith("g:")?"groups":null;
 const visible=listing(cards,{scope:filter,show:two?show:"all",query:search,mode,sort}),rows=visible.map(p=>p.main),jumps=sectionStarts(rows,sort);
 function go(id){SetSettings(false);Page(null);F(id);Mode("any");Person(null);SetShare(null);Choose(null);Comparing(false);}
 function openPerson(p){const c=p.main;if(c.trashed&&!c.group){Person(null);start(c);return;}SetShare(null);Comparing(false);Fresh("");Person(p.id);}
 function back(){const row=visible.findIndex(p=>p.id===selected?.id);Person(null);SetShare(null);opened.current=row;}
 function jump(index,focus=true){const row=document.getElementById("directory-row-"+index);if(focus)row?.focus({preventScroll:true});row?.scrollIntoView({block:focus?"nearest":"start"});}
 function move(e){if(e.key!=="ArrowDown"&&e.key!=="ArrowUp")return;const all=[...e.currentTarget.querySelectorAll(".entry:not(:disabled)")],at=all.indexOf(document.activeElement);const next=all[at+(e.key==="ArrowDown"?1:-1)];if(at>=0&&next){e.preventDefault();next.focus();}}

 // Writing. Nothing is tried after a failure, and with two servers it says exactly where the change arrived and where not.
 async function writeAll(writes){
  const done=[];
  for(const w of writes)try{await clientOf(w.old).save(bookOf(w.old),w.raw,w.old);done.push(w);}catch(e){
   if(!done.length)throw e;
   try{await touch(done.map(d=>d.old));}catch{}
   throw Error("Saved in "+PLACES[done[0].old.place]+", but not in "+PLACES[w.old.place]+". "+e.message+" Compare shows what differs.");
  }
  await touch(done.map(w=>w.old));
 }
 const behind=p=>p.cards.filter(c=>!usable(c)).map(c=>PLACES[c.place]);
 async function put(p,changes){await work(async()=>{await writeAll(p.cards.filter(usable).map(old=>({old,raw:makeCard({...old,...changes},old)})));if(p.linked&&behind(p).length)M("Changed in "+PLACES[own.place]+" only. "+list(behind(p))+" can't be changed right now.");});}
 const toTrash=p=>ask({title:"Move "+p.main.name+" to Trash?",text:(p.linked?"This moves the contact to Trash in both places. ":"")+"You can bring them back from Trash. Other contacts apps may still show them.",yes:"Move to Trash"});
 async function trash(p){if(await toTrash(p))put(p,{trashed:true});}
 function start(old,isGroup=false){
  Conflict(null);SetShare(null);Comparing(false);E(old||null);
  const next=old?{...old}:{name:"",email:[],phone:[],org:"",note:"",nickname:"",title:"",websites:[],birthday:"",anniversary:"",favorite:false,archived:false,addresses:[],relationships:[],group:isGroup,members:[]};
  if(!old){const first=Object.fromEntries(ORDER.map(p=>[p,writable[p][0]?.href])),can=ORDER.filter(p=>first[p]);if(usual)first[usual.place]=usual.href;
   Where({books:first,place:can.length<2?can[0]||"":newIn==="ask"?"":newIn==="both"?isGroup?"radicale":"both":can.includes(newIn)?newIn:can[0]});}
  baseline.current=JSON.stringify(next);D(next);
 }
 function change(k,v){D(d=>({...d,[k]:v}));}
 const dirty=!!draft&&JSON.stringify(draft)!==baseline.current;
 const discard=()=>ask({title:"Discard your changes?",text:"What you changed here is not saved yet.",yes:"Discard",no:"Keep editing",danger:true});
 async function leave(){if(dirty&&!await discard())return false;opened.current="edited";D(null);E(null);Conflict(null);SetShare(null);return true;}
 async function saveDraft(){await work(async()=>{
  if(conflict)return;
  let shown,note="";
  if(!edit){
   const goes=where.place==="both"?["radicale","dav"]:[where.place],id=crypto.randomUUID(),made=[];
   if(!goes.every(p=>where.books[p]))throw Error("Choose where to save this contact.");
   for(const place of goes){
    let raw=makeCard(draft,null);if(goes.length>1){const uid=values(raw,"UID")[0];raw=linkedRaw({raw,uid,place,href:"new",etag:"new"},id);}
    try{await linkFor(place).client.save(where.books[place],raw,null);made.push({place,href:where.books[place],uid:values(raw,"UID")[0]});}catch(e){if(!made.length)throw e;note="Saved in "+PLACES[made[0].place]+" only. "+PLACES[place]+": "+e.message;break;}
   }
   shown=made[0].uid;Fresh(shown);D(null);E(null);
   if(draft.archived){F("archive");Mode("any");Q("");}
   opened.current="edited";Person(shown);SetShare(null);await touch(made);
  }else{
   const saved=makeCard(draft,edit),partner=edit.trashed||edit.group?null:everyone.find(p=>p.linked&&p.cards.some(c=>cardId(c)===cardId(edit)))?.cards.find(c=>c.place!==edit.place);
   try{await clientOf(edit).save(bookOf(edit),saved,edit);}catch(e){if(!(e instanceof RevisionConflict))throw e;Conflict({checked:false,latest:null});return;}
   if(partner)try{if(!usable(partner))throw Error("It can't be changed right now.");await clientOf(partner).save(bookOf(partner),makeCard(carryOver(edit,draft,partner),partner),partner);}catch(e){note="Saved in "+PLACES[edit.place]+" only. "+PLACES[partner.place]+": "+e.message+" Compare shows what differs.";}
   if(!draft.group&&draft.archived!==!!edit.archived){F(draft.archived?"archive":"all");Mode("any");Q("");}
   opened.current="edited";Person(cardId(edit));D(null);E(null);SetShare(null);await touch([edit,...(partner&&usable(partner)?[partner]:[])]);
  }
  if(note)M(note);
 });}
 const latest=async c=>(await clientOf(c).list(bookOf(c))).map(x=>({...x,place:c.place}));
 async function checkServer(){await work(async()=>{const matches=(await latest(edit)).filter(c=>c.href===edit.href&&c.uid===edit.uid&&c.group===edit.group&&!c.trashed&&c.etag);Conflict({checked:true,latest:matches.length===1?matches[0]:null});});}
 async function transfer(source,target,destination){await work(async()=>{const a=verifyTransfer(source,await latest(source)),b=target?verifyTransfer(target,await latest(target)):null,plan=transferPlan(a,b),to=choices.find(c=>c.id===destination),href=b?bookOf(b):verifyDestination(to?.href,await linkFor(to?.place).client.books());await linkFor(b?b.place:to.place).client.save(href,makeCard(plan.data,b),b);D(null);E(null);SetShare(null);F("all");Mode("any");Q("");await touch([{place:b?b.place:to.place,href}]);M(b?"Contact methods combined. Source retained.":destination===source.place+":"+bookOf(source)?"Contact copy created.":"Contact copy created in destination address book.")});}
 async function removeEdited(){const p=everyone.find(p=>p.cards.some(c=>cardId(c)===cardId(edit)));if(!await(edit.group?ask({title:"Delete the group "+edit.name+"?",text:"The people in it stay. You can't undo this.",yes:"Delete group",danger:true}):toTrash(p)))return;work(async()=>{if(edit.group){await clientOf(edit).remove(bookOf(edit),edit);D(null);E(null);await touch([edit]);}else{const others=p.cards.filter(c=>cardId(c)!==cardId(edit)&&usable(c));await writeAll([edit,...others].map(old=>({old,raw:makeCard({...old,trashed:true},old)})));D(null);E(null);}SetShare(null)});}
 function restoreTrashed(){work(async()=>{await clientOf(edit).save(bookOf(edit),makeCard({...edit,trashed:false},edit),edit);D(null);E(null);F(edit.archived?"archive":"all");Mode("any");Q("");await touch([edit])});}
 async function deleteTrashed(){if(await ask({title:"Delete "+edit.name+" for good?",text:(two?"This deletes the contact in "+PLACES[edit.place]+". ":"")+"You can't undo this.",yes:"Delete",danger:true}))work(async()=>{await clientOf(edit).remove(bookOf(edit),edit);D(null);E(null);await touch([edit])});}

 // Linking, comparing and moving between the two servers.
 async function link(a,b){const id=crypto.randomUUID();await writeAll([{old:a,raw:linkedRaw(a,id)},{old:b,raw:linkedRaw(b,id)}]);}
 async function linkPair(pair){await work(async()=>{if(![pair.dav,pair.radicale].every(usable))throw Error("Both places have to answer before two contacts can be linked.");Joining(pair.id);try{await Promise.all([link(pair.dav,pair.radicale),new Promise(r=>setTimeout(r,window.matchMedia("(prefers-reduced-motion: reduce)").matches?0:900))]);M(pair.dav.name+" is shown once now.");}finally{Joining("");}});}
 async function keepApart(pair){await work(async()=>{const [a,b]=usable(pair.dav)?[pair.dav,pair.radicale]:[pair.radicale,pair.dav];await writeAll([{old:a,raw:apartRaw(a,b)}]);});}
 async function split(p){if(!await ask({title:"Show "+p.main.name+" as two people?",text:"The contact in each place stays as it is. You can link them again.",yes:"Show as two"}))return;work(async()=>{if(!p.cards.every(usable))throw Error("Both places have to answer for this.");Comparing(false);await writeAll(p.cards.map(old=>({old,raw:unlinkedRaw(old)})));});}
 async function settleBoth(p,taken){await work(async()=>{await writeAll(settle(p,taken));Comparing(false);M("Saved in both.");});}
 async function carry({target,people:going,move}){await work(async()=>{
  const to=linkFor(target.place).client,arriving=[];let trouble=null;
  for(const p of going){const old=p.main,id=crypto.randomUUID(),raw=copyRaw(old);if(!usable(old)){trouble=Error(PLACES[old.place]+" can't be changed right now.");break;}
   try{const sent=move?raw:linkedRaw({...old,raw},id);await to.importCard(target.href,{raw:sent});arriving.push({old,raw:sent,id});}catch(e){trouble=e;break;}}
  // The contact leaves its old place only after the new place was read again and holds the same contact.
  let done=0;
  if(arriving.length){const there=await to.list(target.href);for(const a of arriving){try{if(!arrived(a.raw,there))throw Error(a.old.name+" could not be confirmed in "+PLACES[target.place]+", so nothing was changed in "+PLACES[a.old.place]+".");await clientOf(a.old).save(bookOf(a.old),move?makeCard({...a.old,trashed:true},a.old):linkedRaw(a.old,a.id),a.old);done++;}catch(e){trouble=e;break;}}}
  Choose(null);await touch([target,...going.map(p=>p.main)]);
  M(trouble?outcome(done+(move?" moved":" copied"),0,1,move?"moved":"copied",going.length-done-1)+" "+trouble.message:done+(done===1?" person":" people")+(move?" moved to ":" copied to ")+PLACES[target.place]+".");
 });}

 const shareFor=card=>({onStart:()=>SetShare({...shareDefaults}),onChange:SetShare,onSave:()=>saveShare(card),onCancel:()=>SetShare(null)});
 function saveShare(card){if(!share||!card||card.group)return;work(async()=>{saveFile([shareCard(card,share)],"text/vcard;charset=utf-8","GoreeCloud-Contact.vcf");SetShare(null);M("Selected contact fields exported. Keep the file private.");});}
 async function downloadBook(){if(!await ask({title:"Export "+(file?.label||"this address book")+"?",text:"The file holds everyone in it, with groups, archived people, Trash and private notes. Anyone who gets the file can read it.",yes:"Export"}))return;await work(async()=>{saveFile([exportBook(await linkFor(file.place).client.list(file.href))],"text/vcard;charset=utf-8","GoreeCloud-Contacts.vcf");M("Export prepared. Keep the downloaded file private.");});}
 async function downloadEncrypted(password){await work(async()=>{const payload=await encryptedBook(await linkFor(file.place).client.list(file.href),password);try{saveFile([payload],"application/octet-stream","GoreeCloud-Contacts.gccbackup");M("Encrypted backup prepared. Keep your passphrase separately.");}finally{payload.fill(0);}});}
 async function previewRecovery(chosenFile,password,view){await work(async()=>{if(chosenFile.size<49||chosenFile.size>MAX_FILE)throw Error("Unsupported backup size.");const bytes=new Uint8Array(await chosenFile.arrayBuffer());let found;try{found=await unlockBackup(bytes,password);}finally{bytes.fill(0);}const now=await linkFor(file.place).client.list(file.href);view({data:found,plan:planBatch(found.contacts,now),groupPlans:previewGroups(found.groupCards,now)});});}
 const after=async(target,text)=>{try{await touch([target]);M(text);}catch{M(text+" The list couldn't be updated. Refresh to see the result.");}};
 async function restoreMissing(ready){await work(async()=>{if(!withinRecoveryLimits(ready))throw Error("Unsupported recovery size.");const result=await linkFor(file.place).client.importBatch(file.href,ready);F("all");Mode("any");Q("");await after(file,batchSummary(result));});}
 async function restoreGroup(plan){await work(async()=>{await linkFor(file.place).client.restoreGroup(file.href,plan);F("groups");Mode("any");Q("");await after(file,"Group restored and verified.");});}
 async function selectImport(e){const picked=e.target.files?.[0];e.target.value="";if(!picked)return;await work(async()=>{if(picked.size>IMPORT_LIMIT)throw Error("Unsupported vCard size (512 KiB maximum).");I({card:readCard(new Uint8Array(await picked.arrayBuffer())),into:usual});});}
 const planned=async(items,into)=>SetBatch({items,into,plan:planBatch(items,await linkFor(into.place).client.list(into.href))});
 async function selectBatch(e){const picked=e.target.files?.[0];e.target.value="";if(!picked)return;await work(async()=>{if(picked.size>BULK_LIMIT)throw Error("Unsupported import size (4 MiB maximum).");await planned(readBatch(new Uint8Array(await picked.arrayBuffer())),usual);});}
 async function confirmBatch(){await work(async()=>{const {items,into}=batch;SetBatch(null);const result=await linkFor(into.place).client.importBatch(into.href,items);F("all");Mode("any");Q("");await after(into,batchSummary(result));});}
 async function confirmImport(){await work(async()=>{const {card,into}=incoming;await linkFor(into.place).client.importCard(into.href,card);I(null);F("all");Mode("any");Q("");await touch([into]);M("Contact imported.");});}
 async function applyManage(picked,action,target){await work(async()=>{
  Manage(null);const all=[];for(const c of picked.filter((c,i)=>picked.findIndex(x=>x.place===c.place&&bookOf(x)===bookOf(c))===i))all.push([c,await latest(c)]);
  const mine=([c])=>picked.filter(x=>x.place===c.place&&bookOf(x)===bookOf(c));
  const plan=action.startsWith("group-")?[groupPlan(picked,target,all[0][1],action)]:all.flatMap(part=>managePlan(mine(part),part[1],action));
  const result=await executeManage(plan,step=>clientOf(step.old).save(bookOf(step.old),makeCard(step.next,step.old),step.old)),text=manageSummary(result);
  try{await touch(picked);M(text);}catch{M(text+" The list couldn't be updated. Refresh to see the result.");}
 });}
 async function trashChosen(){const picked=visible.filter(p=>chosen.includes(p.id));if(!await ask({title:"Move "+picked.length+(picked.length===1?" person":" people")+" to Trash?",text:"You can bring them back from Trash. Other contacts apps may still show them.",yes:"Move to Trash"}))return;
  work(async()=>{const plan=picked.flatMap(p=>p.cards.filter(usable)).map(old=>({old,next:{...old,trashed:true},changed:true})),result=await executeManage(plan,step=>clientOf(step.old).save(bookOf(step.old),makeCard(step.next,step.old),step.old));Choose(null);await touch(plan.map(x=>x.old));M(outcome(picked.length===1?"1 person in Trash":result.unconfirmed?result.changed+" changed":picked.length+" people in Trash",0,result.unconfirmed,"changed",result.notAttempted));});}
 function signOut(place){if(links.length<2)return signOutAll();Links(l=>l.filter(x=>x.place!==place));keep(place,null);}
 async function signOutAll(){if(dirty&&!await discard())return;store.current={};Data({});Links([]);SetSettings(false);Page(null);Hidden([]);NewIn("radicale");Marking("two");Show("all");FileBook("");AutoRefresh(false);Manage(null);Choose(null);Moving(null);Showing(false);Comparing(false);Fresh("");Conflict(null);D(null);E(null);SetShare(null);M("");Q("");F("all");Mode("any");Sort("name");I(null);SetBatch(null);Person(null);Theme("auto");ShowPhotos(true);ShowDetails(true);Compact(false);}

 // Closing the page or going back must not lose an unsaved draft without asking.
 useEffect(()=>{if(!dirty)return;const stop=e=>e.preventDefault();window.addEventListener("beforeunload",stop);return()=>window.removeEventListener("beforeunload",stop);},[dirty]);
 // The browser's Back button closes what is open before it leaves the app. The history entry holds no contact data.
 const layers=links.length?[question,moving,showing,draft,incoming,batch,manage,comparing,settings&&page&&phone(),settings,chosen,selected&&phone(),parent&&phone()].filter(Boolean).length:0,layer=layers>0;
 useEffect(()=>{if(layer&&!history.state?.contactsLayer)history.pushState({contactsLayer:true},"");},[!!layer]);
 useEffect(()=>{
  const close=()=>{
   if(passBack.current){passBack.current=false;return;}
   if(!layer)return;
   const again=()=>history.pushState({contactsLayer:true},"");
   if(question){again();answer(false);return;}
   if(busy){again();return;}
   if(moving||showing){if(layers>1)again();Moving(null);Showing(false);return;}
   // The page stays until the question is answered. After "Discard", its entry in the history goes too.
   if(draft&&dirty){again();leave().then(left=>{if(left&&layers===1){passBack.current=true;history.back();}});return;}
   if(layers>1)again();
   if(draft){leave();return;}
   if(incoming)I(null);else if(batch)SetBatch(null);else if(manage)Manage(null);else if(comparing){opened.current="edited";Comparing(false);}else if(settings&&page&&phone())Page(null);else if(settings){SetSettings(false);Page(null);}
   else if(chosen)Choose(null);else if(selected)back();else go(parent);
  };
  window.addEventListener("popstate",close);return()=>window.removeEventListener("popstate",close);
 });
 // On a phone the list and the person are separate pages, so keyboard and screen-reader focus follows the page.
 useEffect(()=>{
  const from=opened.current;opened.current=null;
  if(draft&&!edit?.trashed||incoming||batch||comparing)heading.current?.focus({preventScroll:true});
  else if(typeof from==="number")document.getElementById("directory-row-"+from)?.focus();
  else if(selected&&!draft&&(from==="edited"||phone()))heading.current?.focus();
 },[selected?.id,!!draft,!!incoming,!!batch,comparing]);

 if(!links.length)return <main className="signed-out"><div className="book-page"><header className="welcome"><img className="brand-icon" src="/assets/contacts-icon.svg" alt="" width="112" height="112"/><h1>Contacts</h1><p>Open your address book.</p></header>
  <div className="doors">{msg&&<p role="alert" className="notice">{msg}</p>}{busy&&<p role="status">Working…</p>}
  {known?.length>1?<>{known.map(({place,server})=><section key={place} aria-label={PLACES[place]}><div className="door"><Mark place={place}/><div><h2>{PLACES[place]}</h2><p>{server.slice(8)}</p></div></div>{place==="dav"&&<p className="quiet">Use a password that you made for this app in DAV, not the one of your account.</p>}<SignInForm place={place} server={server} busy={busy} onLogin={login}/></section>)}<p className="quiet">One is enough. Add the other whenever you like. Each password goes only to its own server and is forgotten when you close this tab.</p></>
   :<section aria-label="Sign in"><SignInForm place={known?.[0].place} server={known?.[0].server} ask={known===null} busy={busy||known===undefined} onLogin={login} primary/><p className="quiet">Your password stays in this browser tab. This web app only passes it on to {known?<strong>{known[0].server.slice(8)}</strong>:"the server you name here"}.</p></section>}</div></div>
  <div className="thumb-index" aria-hidden="true">{[..."ABCDEFGH"].map((l,i)=><span key={l} className={"tint-"+[0,1,2,3,4,5,0,1][i]}>{l}</span>)}</div></main>;

 const subtitle=filter==="all"&&!search&&mode==="any"?(two&&show!=="all"?inShow[show]:count.all)+((two&&show!=="all"?inShow[show]:count.all)===1?" person":" people")+(two&&show==="all"?" in two places":""):visible.length+(filter==="groups"?visible.length===1?" group":" groups":visible.length===1?" person":" people");
 const picked=chosen?visible.filter(p=>chosen.includes(p.id)):[],pair=picked.length===2&&picked.every(p=>!p.linked)&&picked[0].main.place!==picked[1].main.place;
 const color=draft&&!edit?.trashed?draft.uid?tint(draft):5:selected&&!editing?tint(selected.main):null,letter=draft&&!edit?.trashed?draft.name?sectionLabel(draft.name):null:selected&&!editing?sectionLabel(selected.main.name):null;
 const tabLetters=letter&&!jumps.some(([l])=>l===letter)&&jumps.length?[...jumps,[letter,0]].sort(([a],[b])=>a.localeCompare(b)):jumps;
 const createIn=["radicale","dav"].find(p=>linkFor(p)&&!failed(p)&&p==="radicale"),frozen=!!selected&&!selected.cards.some(usable);
 const nav=(id,icon,n)=><button type="button" className="nav" key={id} title={TITLES[id]} aria-current={!settings&&filter===id?"page":undefined} disabled={locked||!!manage} onClick={()=>{go(id);if(id==="all")Show("all");}}><Icon name={icon}/><span>{TITLES[id]}</span>{n>0&&<small aria-hidden="true">{n}</small>}</button>;
 const setPage=page||"places";
 return <main className="signed-in" data-page={manage||settings||pageOpen||comparing?"detail":"list"}>
 <div className="rail"><div className="identity"><img className="brand-icon" src="/assets/contacts-icon.svg" alt="" width="38" height="38"/><h1>Contacts</h1></div><nav aria-label="Contacts">
  {nav("all","contacts",count.all)}{nav("favorites","star",count.favorites)}{nav("groups","users",count.groups)}{nav("archive","archive",count.archive)}
  {two&&<><h2>Kept in</h2>{links.map(({place})=><button type="button" key={place} className="nav home" title={PLACES[place]} aria-current={!settings&&filter==="all"&&show===place?"page":undefined} disabled={locked||!!manage} onClick={()=>{go("all");Show(place);}}><Mark place={place}/><span>{PLACES[place]}<small className={failed(place)?"bad":""}>{failed(place)?data[place].away?"Not answering":"Not up to date":data[place]?.read.phase==="reading"?"Updating…":"Up to date"}</small></span><small aria-hidden="true">{inShow[place]}</small></button>)}</>}
  <span className="spacer"/>{nav("trash","trash",count.trash)}
  <button type="button" className="nav" title="Settings" aria-current={settings?"page":undefined} disabled={locked||!!manage} onClick={()=>{Choose(null);SetSettings(true);}}><Icon name="settings"/><span>Settings</span></button></nav></div>
 <nav className="bar" aria-label="Main">{[["all","contacts","People"],["favorites","star","Favorites"],["groups","users","Groups"]].map(([id,icon,name])=><button type="button" key={id} aria-current={!settings&&filter===id?"page":undefined} disabled={locked||!!manage} onClick={()=>go(id)}><Icon name={icon}/>{name}</button>)}<button type="button" aria-current={settings?"page":undefined} disabled={locked||!!manage} onClick={()=>{Choose(null);Page(null);SetSettings(true);}}><Icon name="settings"/>Settings</button></nav>
 {msg&&<p role="alert" className="notice">{msg}</p>}{busy&&<p role="status">Working…</p>}
 {settings?<div className={"settings"+(page?" on-page":"")}><section className="settings-nav" aria-label="Settings"><h2>Settings</h2><ul>{PAGES.map(([id,name,icon])=><li key={id}><button type="button" className="nav" aria-current={setPage===id?"page":undefined} disabled={busy} onClick={()=>Page(id)}><Icon name={icon}/><span>{name}</span></button></li>)}</ul><button type="button" className="nav" disabled={busy} onClick={signOutAll}><Icon name="log-out"/><span>Sign out</span></button></section>
 <section className="settings-panel" key={setPage} aria-label={PAGES.find(([id])=>id===setPage)[1]}><header className="settings-head"><IconButton icon="arrow-left" label="Back to Settings" className="narrow-only" onClick={()=>Page(null)}/><h2>{PAGES.find(([id])=>id===setPage)[1]}</h2></header>
  {setPage==="places"&&<><PlacesSettings known={known||links.map(l=>({place:l.place,server:l.client.origin}))} links={links} data={data} hidden={hidden} cards={links.flatMap(l=>data[l.place]?.cards||[])} busy={busy} newIn={newIn} marks={marking} onNewIn={NewIn} onMarks={Marking} onHide={(id,off)=>Hidden(h=>off?[...h,id]:h.filter(x=>x!==id))} onRefresh={l=>work(()=>refresh([l]))} onLeave={l=>{signOut(l.place);Show("all");Person(null);}} onLogin={login}/><div className="up-to-date"><p className="quiet">{readLabel(read)}</p><Switch label="Keep the list up to date" help="Looks for changes every minute while the list is open. Turns off when you sign out." checked={autoRefresh} disabled={busy} onChange={e=>AutoRefresh(e.target.checked)}/></div></>}
  {setPage==="look"&&<><div className="field-grid"><label>Theme<select value={theme} onChange={e=>Theme(e.target.value)}><option value="auto">Follow system</option><option value="light">Light</option><option value="dark">Dark</option></select></label><label>Sort by<select value={sort} onChange={e=>Sort(e.target.value)}><option value="name">Name A–Z</option><option value="reverse">Name Z–A</option><option value="org">Organization</option></select></label></div>
   <Switch label="Show photos in the list" checked={showPhotos} onChange={e=>ShowPhotos(e.target.checked)}/><Switch label="Show details under names" checked={showDetails} onChange={e=>ShowDetails(e.target.checked)}/><Switch label="Compact list" checked={compact} onChange={e=>Compact(e.target.checked)}/></>}
  {setPage==="same"&&<>{two&&<SamePerson cards={cards.filter(usable)} busy={busy} joining={joining} onLink={linkPair} onApart={keepApart}/>}<div className="setting"><div><strong>Possible duplicates</strong><p>People in the same place who share a phone number or email address.</p></div><button type="button" aria-label="Review possible duplicates" disabled={busy} onClick={()=>{go("all");Mode("duplicates");Q("");}}>Review</button></div></>}
  {setPage==="files"&&(file?<>{choices.length>1&&<label className="book-choice">Address book<select value={file.id} disabled={busy} onChange={e=>FileBook(e.target.value)}>{choices.map(b=><option key={b.id} value={b.id}>{b.label}</option>)}</select></label>}<BackupPanel key={file.id} bookName={file.name} disabled={busy} onExport={downloadEncrypted}/>{open.includes(file)?<RecoveryPanel key={"recovery:"+file.id} bookName={file.name} disabled={busy} onPreview={previewRecovery} onRestore={restoreMissing} onGroup={restoreGroup}/>:<p className="quiet">Nothing can be brought back into {file.name} right now, because it can't be changed.</p>}<div className="setting"><div><strong>Plain export</strong><p>Every contact in one readable file. Keep it somewhere private.</p></div><button type="button" aria-label="Export address book" disabled={busy} onClick={downloadBook}>Export</button></div></>:<p className="nothing">There is no address book yet.</p>)}
  {setPage==="privacy"&&<ul className="plain-text"><li>Your {two?"passwords and these settings are":"password and these settings are"} forgotten when you sign out or close the tab.</li><li>Photos are never loaded from other websites.</li>{two&&<li>Each password goes only to its own server.</li>}<li>A web page can't block screenshots.</li></ul>}
  {setPage==="ai"&&<p className="lead">Contacts has no AI feature yet. Nothing about your contacts is sent to an AI service.</p>}
  {setPage==="help"&&<About/>}</section></div>
 :manage?<ManagePanel cards={manage.cards} groups={groups.filter(usable)} first={manage.first} busy={busy} onCancel={()=>Manage(null)} onApply={applyManage}/>
 :<div className={"workspace"+(color===null?"":" tinted tint-"+color)}><section className={"list-pane directory-panel"+(compact?" compact-directory":"")+(editing?" locked":"")} aria-label={title}>
  <header className="list-head">{parent&&<IconButton icon="arrow-left" label={"Back to "+TITLES[parent]} className="narrow-only" disabled={locked} onClick={()=>go(parent)}/>}<div className="list-title"><h2>{title}</h2><p><span className={two&&filter==="all"?"wide-only":undefined}>{subtitle}</span>{two&&filter==="all"&&<button type="button" className="narrow-only show-button" disabled={locked} onClick={()=>Showing(true)}><strong>{show==="all"?"Both places":show==="both"?"In both":"In "+PLACES[show]}</strong><Icon name="chevron-down"/></button>}<span aria-hidden="true" className={"read-"+read.phase+(two?" narrow-only":"")}>{shortRead(read)}</span><span aria-live="polite" className="sr-only">{readLabel(read)}</span></p></div>
   <Menu icon="more" label="More" disabled={locked}>
    <button type="button" onClick={()=>work(()=>refresh())}><Icon name="refresh-cw"/>Refresh</button>
    <button type="button" className="narrow-only" onClick={()=>go("archive")}><Icon name="archive"/>Archived</button><button type="button" className="narrow-only" onClick={()=>go("trash")}><Icon name="trash"/>Trash</button>
    <button type="button" disabled={!visible.length||filter==="groups"||filter==="trash"} onClick={()=>{Person(null);Comparing(false);Choose([]);}}><Icon name="check"/>Choose several</button>
    <button type="button" disabled={!cards.length||!availableActions(rows).length} onClick={()=>{Person(null);Manage({cards:visible.flatMap(p=>p.cards).filter(c=>usable(c)&&manageActions.some(([id])=>manageEligible(c,id)))})}}><Icon name="list-checks"/>Manage contacts</button>
    <button type="button" disabled={!open.length} onClick={()=>{go("groups");start(null,true)}}><Icon name="users"/>New group</button>
    {two&&<button type="button" onClick={()=>{Page("same");SetSettings(true);}}><Icon name="link"/>Same person twice</button>}<hr/>
    <label className="menu-file"><Icon name="upload"/>Import one contact<input type="file" accept=".vcf,text/vcard,text/x-vcard" disabled={!usual||locked} id="single-file" onChange={selectImport}/></label>
    <label className="menu-file"><Icon name="upload"/>Import several contacts<input type="file" accept=".vcf,text/vcard,text/x-vcard" disabled={!usual||locked} id="bulk-file" onChange={selectBatch}/></label>
    <button type="button" disabled={!file} onClick={downloadBook}><Icon name="download"/>Export address book</button>
    {createIn&&<><hr/><form onSubmit={e=>{e.preventDefault();work(async()=>{const l=linkFor(createIn);await l.client.createBook(newBook);N("");go("all");await refresh([l]);M("Address book created.");})}}><label>New address book{two&&" in "+PLACES[createIn]}<input value={newBook} onChange={e=>N(e.target.value)} required maxLength={120}/></label><button>Create address book</button></form></>}
   </Menu>
   {filter==="groups"?<button type="button" className="primary round-on-phone" aria-label="New group" disabled={!open.length||locked} onClick={()=>start(null,true)}><Icon name="plus"/><span>New</span></button>:<button type="button" className="primary round-on-phone" aria-label="New contact" disabled={!open.length||locked} onClick={()=>{go("all");start(null)}}><Icon name="plus"/><Icon name="user-plus"/><span>New</span></button>}</header>
  {silent.map(p=><div className="silent" role="status" key={p}><Icon name="triangle-alert"/><div><strong>{two?PLACES[p]:"Your contacts server"} {data[p].away?"is not answering":"couldn't be read"}</strong><p>{data[p].read.lastSuccess?"You see it as it was at "+new Date(data[p].read.lastSuccess).toLocaleTimeString([],{hour:"numeric",minute:"2-digit"})+".":"Nothing was read from it yet."}</p></div><IconButton icon="refresh-cw" label={"Try "+(two?PLACES[p]:"the server")+" again"} disabled={busy||locked} onClick={()=>work(()=>refresh([linkFor(p)]))}/></div>)}
  {chosen?<div className="chosen" role="group" aria-label="With the chosen people"><strong aria-live="polite">{picked.length} chosen</strong>
    {two&&<IconButton icon="link" label="Link the two chosen" disabled={busy||!pair||!picked.every(p=>usable(p.main))} onClick={()=>work(async()=>{const [a,b]=picked;await link(a.main,b.main);Choose(null);M(a.main.name+" is shown once now.");})}/>}
    <IconButton icon="users" label="Add the chosen to a group" disabled={busy||!picked.length||!groups.length} onClick={()=>{const c=picked.flatMap(p=>p.cards).filter(usable);Choose(null);Manage({cards:visible.flatMap(p=>p.cards).filter(usable),first:{ids:c.map(cardId),action:"group-add"}});}}/>
    {two&&<IconButton icon="copy" label="Copy or move the chosen" disabled={busy||!picked.length} onClick={()=>Moving(picked)}/>}
    <IconButton icon="trash" label="Move the chosen to Trash" disabled={busy||!picked.some(p=>p.cards.some(usable))} onClick={trashChosen}/><IconButton icon="close" label="Choose nobody" disabled={busy} onClick={()=>Choose(null)}/></div>
  :<div className="search-row"><label className="search"><Icon name="search"/><span className="sr-only">Search contacts</span><input type="search" value={search} onChange={e=>Q(e.target.value)} placeholder={two?"Search both places":"Search"}/></label>
   <Menu icon="sliders-horizontal" label="Sort and filter" disabled={locked}>
    <label>Sort<select value={sort} onChange={e=>Sort(e.target.value)}><option value="name">Name A–Z</option><option value="reverse">Name Z–A</option><option value="org">Organization</option></select></label>
    <label>Show<select value={mode} disabled={filter==="groups"||filter==="trash"} onChange={e=>Mode(e.target.value)}><option value="any">All entries</option><option value="phone">With phone</option><option value="email">With email</option><option value="duplicates">Possible duplicates ({duplicateCount(cards)})</option></select></label>
    {jumps.length>1&&<label>Jump to section<select value="" onChange={e=>{const index=Number(e.target.value);if(e.target.value!==""&&Number.isInteger(index)&&index>=0&&index<visible.length)jump(index);}}><option value="">Choose a letter</option>{jumps.map(([l,index])=><option key={l} value={index}>{l}</option>)}</select></label>}
   </Menu></div>}
  {two&&!["groups","trash"].includes(filter)&&<div className="from wide-only" role="group" aria-label="Show people from">{[["all","All"],...ORDER.map(p=>[p,PLACES[p]]),["both","In both"]].map(([id,name])=><button type="button" key={id} aria-pressed={show===id} disabled={locked} onClick={()=>Show(id)}>{name}</button>)}</div>}
  {mode!=="any"&&<button type="button" className="chip" disabled={locked} onClick={()=>Mode("any")}>{({phone:"With phone",email:"With email",duplicates:"Possible duplicates"})[mode]}<Icon name="close"/><span className="sr-only">Show all entries</span></button>}
  <div className="list-scroll" onKeyDown={move}>
   {mode==="duplicates"&&filter!=="groups"&&<p className="quiet">Shared phone numbers or emails are possible matches, not proof of duplicates. Review individually; no automatic merge.</p>}
   {!visible.length&&<p className="nothing">{read.phase==="reading"?"Loading your contacts…":read.phase==="failed"&&!cards.length?"Address book not loaded. Refresh to retry.":"No matching entries."}</p>}
   {sections(rows,sort).map(({label,items})=><section key={label+items[0].index} aria-label={label||undefined}>{label&&<h3>{label}</h3>}<ul>{items.map(({card:c,index})=>{const p=visible[index],on=chosen?.includes(p.id);return <li key={p.id}><button type="button" id={"directory-row-"+index} className={"entry"+(on?" picked":"")} aria-current={!chosen&&p.id===selected?.id?"true":undefined} aria-pressed={chosen?!!on:undefined} disabled={locked} onClick={()=>chosen?Choose(on?chosen.filter(x=>x!==p.id):[...chosen,p.id].slice(0,MANAGE_LIMIT)):openPerson(p)}>{on?<span className="avatar tick" aria-hidden="true"><Icon name="check"/></span>:<Avatar card={c} show={showPhotos}/>}<span><strong>{c.name}</strong>{(c.group||showDetails)&&<small>{primaryLine(c)}</small>}</span>{c.favorite&&!c.group&&<><Icon name="star" solid/><span className="sr-only">Favorite</span></>}{marks&&<Marks person={p} silent={silent}/>}</button></li>})}</ul></section>)}
  </div>{jumps.length>2&&<LetterStrip jumps={jumps} onJump={jump}/>}</section>
 {jumps.length>0?<LetterTabs key={fresh} jumps={tabLetters} current={letter} onJump={jump}/>:<div className="tabs"/>}
 <div className={"pane"+(fresh&&selected?.cards.some(c=>c.uid===fresh)?" fresh":"")}>{!editing&&(comparing&&selected?.linked?<Compare key={selected.id} person={selected} bookName={nameOf} busy={busy} heading={heading} onSave={taken=>settleBoth(selected,taken)} onClose={()=>{opened.current="edited";Comparing(false);}} onSplit={()=>split(selected)}/>
  :selected?<PersonView key={selected.id} person={selected} cards={cards} groups={groups} busy={busy} frozen={frozen} showPhotos={showPhotos} share={share} heading={heading} marks={marks&&two} onBack={back} onEdit={()=>start(own,own.group)} onFavorite={()=>put(selected,{favorite:!selected.main.favorite})} onArchive={()=>put(selected,{archived:!selected.main.archived})} onTrash={()=>trash(selected)} onSplit={()=>split(selected)} onOpen={c=>openPerson(everyone.find(p=>p.cards.some(x=>cardId(x)===cardId(c)))||{main:c,id:cardId(c)})} onGroup={g=>go("g:"+cardId(g))} shareProps={shareFor(selected.main)}
    note={!frozen?null:failed(selected.main.place)?(two?PLACES[selected.main.place]:"The server")+" is not answering. You can change this again when it does.":"This address book is read only for you."}
    kept={two&&!selected.main.trashed&&<KeptIn person={selected} bookName={nameOf} silent={silent} busy={busy} onCompare={()=>Comparing(true)} canCopy={!selected.main.group&&usable(selected.main)&&writable[selected.main.place==="dav"?"radicale":"dav"].length>0} onCopy={()=>Moving([selected])}/>}/>
  :<div className="empty"><Icon name="contacts"/><p>{count.all?"Choose someone to see their details.":read.phase==="ready"?"Add your first contact with the button above the list.":""}</p></div>)}
 {batch&&<BatchPreview batch={batch} bookName={batch.into.label} busy={busy} heading={heading} onConfirm={confirmBatch} onCancel={()=>SetBatch(null)} books={open} into={batch.into.id} onInto={id=>work(()=>planned(batch.items,open.find(b=>b.id===id)))}/>}
 {incoming&&<ImportPreview card={incoming.card} bookName={incoming.into.label} busy={busy} heading={heading} onConfirm={confirmImport} onCancel={()=>I(null)} books={open} into={incoming.into.id} onInto={id=>I(v=>({...v,into:open.find(b=>b.id===id)}))}/>}
 {draft&&(edit?.trashed&&!edit.group?<TrashedContact card={edit} busy={busy||!usable(edit)} heading={heading} onRestore={restoreTrashed} onCancel={leave} onDelete={deleteTrashed}/>
  :<Editor draft={draft} edit={edit} contacts={contacts.filter(c=>edit?c.place===edit.place&&bookOf(c)===bookOf(edit):c.place===where.place&&bookOf(c)===where.books[where.place]).sort(byName)} cards={cards.filter(usable)} books={open} busy={busy} conflict={conflict} share={share} shareProps={shareFor(edit)} heading={heading} change={change} onSubmit={saveDraft} onCancel={leave} onCheck={checkServer} onLoadLatest={()=>{start(conflict.latest);M("Server version loaded. Review and edit again.")}} onPhoto={e=>{const picture=e.target.files?.[0];e.target.value="";if(picture)work(async()=>change("photoEdit",await selectPhoto(picture)))}} onTransfer={transfer} onRemove={removeEdited}
    where={{missing:!edit&&!where.place,choice:!edit&&<SaveIn where={where} books={writable} group={draft.group} busy={busy} onChange={w=>{Where(w);if(draft.group)change("members",[]);}}/>}} note={edit&&selected?.linked?"You see what "+PLACES[edit.place]+" has. A change is saved in both places.":null}/>)}</div></div>}
 {showing&&<ShowSheet show={show} counts={inShow} books={books} onShow={Show} onClose={()=>Showing(false)}/>}
 {moving&&<MoveSheet people={moving} books={writable} onAnswer={a=>{Moving(null);if(a)carry(a);}}/>}
 {question&&<Question key={question.title} {...question} onAnswer={answer}/>}</main>;
}
createRoot(document.getElementById("root")).render(<App/>);
