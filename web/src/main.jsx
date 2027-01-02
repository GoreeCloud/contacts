import {transferPlan} from "./transfer.js";
import {MANAGE_LIMIT,manageActions,manageEligible,availableActions,managePlan,manageSummary} from "./bulk-manage.js";
import {groupPlan} from "./group-membership.js";
import React,{useState as S,useEffect,useRef} from "react";
import {createRoot} from "react-dom/client";
import {Dav,NotAnswering,typedOrigin,knownServer,byName} from "./dav.js";
import {Ledger,LeftHere,MemoryVault,HERE} from "./ledger.js";
import {Vault} from "./vault.js";
import {sync} from "./sync.js";
import {asNew} from "./merge.js";
import {WAITS,phaseOf,stateOf,personState,held,people} from "./state.js";
import {keepUpToDate,onNewVersion,startNewVersion} from "./update.js";
import {makeCard,values,primaryLine} from "./cards.js";
import {exportBook,encryptedBook} from "./export.js";
import {unlockBackup,MAX_FILE,withinRecoveryLimits} from "./backup-recovery.js";
import {previewGroups,verifyGroup} from "./group-recovery.js";
import {duplicatePaths,sections,sectionStarts,sectionLabel} from "./directory.js";
import {readCard,IMPORT_LIMIT,importPath,assertImportNew} from "./import.js";
import {readBatch,BULK_LIMIT,planBatch,batchSummary} from "./bulk.js";
import {shareCard,shareDefaults} from "./share.js";
import {selectPhoto} from "./photo.js";
import {tint} from "./person.js";
import {bookOf,listing} from "./book.js";
import {Avatar,Icon,IconButton,Menu,Question} from "./ui.jsx";
import {PersonView} from "./person.jsx";
import {Editor,Switch} from "./editor.jsx";
import {About,BackupPanel,BatchPreview,ImportPreview,ManagePanel,RecoveryPanel,TrashedContact} from "./panels.jsx";
import {LetterStrip,LetterTabs,SaveIn} from "./dav.jsx";
import {Strip} from "./strip.jsx";
import {ClosedFile,Leafing,SyncPage,Welcome,WhichOne} from "./offline.jsx";
import "./style.css";
const NOTHING={account:null,books:[],cards:[],last:null,waiting:0,auto:true,told:false},LOOK={theme:"auto",sort:"name",photos:true,details:true,compact:false,hidden:[]},TITLES={all:"Everyone",favorites:"Favorites",archive:"Archived",trash:"Trash",groups:"Groups"};
const PAGES=[["sync","Sync","refresh-cw"],["look","Look","palette"],["same","Possible duplicates","users"],["files","Backup and files","archive"],["privacy","Privacy","lock"],["ai","AI","sparkle"],["help","Help and problem reports","circle-question"]];
const phone=()=>window.matchMedia("(max-width: 719px)").matches;
function saveFile(parts,type,name){const url=URL.createObjectURL(new Blob(parts,{type})),a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
// This device's own storage. A browser that has none still works with an account, and then keeps nothing.
async function openStore(){try{return await Ledger.open(await Vault.open());}catch{return null;}}
// waiting: what can be sent. What a person has to look at first is not counted.
const snapshot=l=>({account:l.account,books:l.books,cards:l.cards(),last:l.meta.last,waiting:l.waiting().filter(r=>!r.clash&&!r.refused).length,auto:l.meta.auto,told:l.meta.told});

function App({first}){
 // ledger: the contacts on this device. disk: the same when it can really keep something; null when the browser has no storage for it.
 const ledger=useRef(first),disk=useRef(first),client=useRef(null);
 const [data,Data]=S(()=>first?snapshot(first):NOTHING),[look,Look]=S(()=>({...LOOK,...first?.meta.prefs}));
 const account=data.account,mine=()=>ledger.current.cards();
 function show(){const next=ledger.current?snapshot(ledger.current):NOTHING;Data(next);}
 function use(next){if(ledger.current)ledger.current.onChange=null;ledger.current=next;if(next)next.onChange=show;show();}
 // Another tab wrote something. Everything is read again from the device.
 useEffect(()=>{if(disk.current){ledger.current=null;if(disk.current.account)use(disk.current);disk.current.vault.others=()=>disk.current.again().then(()=>{const d=disk.current;if(ledger.current===d){if(d.account)Look(l=>({...l,...d.meta.prefs}));else forget();}else if(!ledger.current&&d.account){use(d);Look(l=>({...l,...d.meta.prefs}));}},()=>{});}},[]);
 // How it looks is remembered with the contacts, and forgotten with them.
 const wear=change=>{Look(l=>({...l,...change}));if(ledger.current?.account)ledger.current.note({prefs:{...look,...change}}).catch(()=>{});};
 const {theme,sort,photos:showPhotos,details:showDetails,compact,hidden}=look,Sort=v=>wear({sort:v});

 // The DAV that the gateway names: undefined while it can't be asked, null when it does not say, and then the person types the address.
 const [known,Known]=S(undefined),[door,Door]=S(null),[keep,Keep]=S(true),[again,Again]=S(null);
 const [online,Online]=S(navigator.onLine);
 useEffect(()=>{const on=()=>Online(true),off=()=>Online(false);window.addEventListener("online",on);window.addEventListener("offline",off);return()=>{window.removeEventListener("online",on);window.removeEventListener("offline",off);};},[]);
 const [newer,Newer]=S(false);const untouched=useRef(null);useEffect(()=>onNewVersion(Newer,()=>untouched.current()),[]);
 const [fileBook,FileBook]=S(""),[where,Where]=S("");
 const [search,Q]=S(""),[filter,F]=S("all"),[edit,E]=S(null),[draft,D]=S(null),[msg,M]=S(""),[busy,U]=S(false);
 const [manage,Manage]=S(null),[chosen,Choose]=S(null),[fresh,Fresh]=S("");
 const inFlight=useRef(false);
 // One question at a time. The answer to an earlier one that is still open is no.
 const [question,SetQuestion]=S(null),passBack=useRef(false);
 const ask=q=>new Promise(done=>{question?.done(false);SetQuestion({...q,done});});
 function answer(ok){SetQuestion(null);question?.done(ok);}
 const [conflict,Conflict]=S(null);
 const [person,Person]=S(null),heading=useRef(null),opened=useRef(null),baseline=useRef("");
 const [settings,SetSettings]=S(false),[page,Page]=S(null);
 useEffect(()=>{if(known===undefined)knownServer().then(Known);},[online,door,account?.id,settings]);
 useEffect(()=>{document.documentElement.dataset.gcTheme=theme;return()=>{delete document.documentElement.dataset.gcTheme}},[theme]);
 const [mode,Mode]=S("any"),[incoming,I]=S(null),[batch,SetBatch]=S(null),[share,SetShare]=S(null);
 async function work(fn){if(inFlight.current)return;inFlight.current=true;U(true);M("");try{await fn()}catch(e){M(e.message||"That did not work. Try again.")}finally{inFlight.current=false;U(false)}}

 // Syncing runs beside everything else and never blocks it. A fault is told, and it is tried again later, each time after a longer wait.
 const [phase,Phase]=S("idle"),[problem,Problem]=S(""),[moved,Moved]=S(null);
 const flow=useRef({running:false,more:false,failed:0,timer:0,since:0});
 function later(ms){const f=flow.current;clearTimeout(f.timer);f.timer=setTimeout(()=>run(),ms);}
 async function run(byHand=false){
  const f=flow.current,l=ledger.current;
  if(l?.account?.kind!=="dav"||!byHand&&!l.meta.auto&&!f.failed)return;
  if(!client.current){Phase("signin");return;}
  if(f.running){f.more=true;return;}
  if(!navigator.onLine){Phase("offline");return;}
  clearTimeout(f.timer);f.running=true;f.more=false;Phase("running");
  try{
   const go=()=>sync(l,client.current,Moved);
   // Two tabs never sync at the same time. The second one waits, and then usually finds nothing left to do.
   await (l.kept&&navigator.locks?navigator.locks.request("goreecloud-contacts-sync",go):go());
   if(ledger.current!==l)return;
   f.failed=0;Problem("");Phase("idle");
  }catch(e){
   if(ledger.current!==l||e instanceof LeftHere)return;
   if(f.restart){f.restart=false;later(50);return;}
   const next=phaseOf(e,navigator.onLine);if(next==="signin")client.current=null;
   Problem(next==="trouble"?e.message:"");Phase(next);
   if(next!=="signin")later(WAITS[Math.min(f.failed++,WAITS.length-1)]*1000);
  }finally{f.running=false;f.since=Date.now();Moved(null);if(f.more&&client.current&&!f.failed)later(0);}
 }
 function restart(){flow.current.restart=true;client.current?.again();}
 const runner=useRef(run);runner.current=run;
 useEffect(()=>{if(account?.kind==="dav")runner.current();},[account?.id]);
 // After a change, when the connection is back, when somebody comes back to the page, and every minute while it is open.
 useEffect(()=>{if(data.waiting&&account?.kind==="dav"&&!flow.current.failed){const t=setTimeout(()=>runner.current(),250);return()=>clearTimeout(t);}},[data.waiting,data.cards]);
 useEffect(()=>{if(account?.kind!=="dav")return;if(!online){if(client.current)Phase("offline");}else runner.current();},[online]);
 useEffect(()=>{
  const back=()=>{if(document.visibilityState==="visible"&&Date.now()-flow.current.since>5000)runner.current();};
  document.addEventListener("visibilitychange",back);const timer=setInterval(()=>{if(document.visibilityState==="visible"&&!flow.current.failed)back();},60000);
  return()=>{document.removeEventListener("visibilitychange",back);clearInterval(timer);};
 },[]);
 // Without storage, closing the page would lose what was not sent yet.
 const fragile=!!account&&!ledger.current.kept&&data.waiting>0;

 // Signing in. The password goes into the client and nowhere else. Who is on this device already goes along.
 async function login(server,username,password,clear){await work(async()=>{
  // Which DAV it is may not be known yet, because the page was opened without a connection.
  let home=account?.server||known;if(home===undefined){home=await knownServer();Known(home);if(home===null)throw Error("Type the address of your GoreeCloud DAV as well.");}
  const make=at=>new Dav(at,username,password);
  if(home===undefined){
   if(account)throw Error("Can't reach Contacts. Check your connection.");
   clear();Door("closed");Again({make,username});return;
  }
  const dav=make(home||typedOrigin(server));clear();Again(null);await enter(dav,username);
 });}
 async function enter(dav,username){
  const was=ledger.current?.account;
  try{await dav.books();}catch(e){if(!was&&phaseOf(e,navigator.onLine)==="offline"){Door("closed");Again({make:()=>dav,username});return;}throw e;}
  client.current=dav;Door(null);Again(null);
  if(was?.kind==="dav"){run(true);return;}
  const l=was?ledger.current:keep&&disk.current||await Ledger.open(new MemoryVault());
  await l.note({account:{kind:"dav",id:was?.id||crypto.randomUUID(),user:username,server:dav.origin},last:null,...(was?{}:{prefs:look})});
  if(l.kept)navigator.storage?.persist?.().catch(()=>{});
  use(l);if(was)run(true);
 }
 // The file is closed: signing in goes on by itself when the connection is back.
 const [lifted,Lifted]=S(false);
 useEffect(()=>{
  if(!again)return;let stop=false,t;
  const attempt=async()=>{
   if(navigator.onLine)try{
    const home=known||await knownServer();if(stop)return;Known(home);if(home===null){M("Type the address of your GoreeCloud DAV as well.");Door("form");Again(null);return;}if(!home)throw Object.assign(new NotAnswering(""),{lost:true});
    const dav=again.make(home);await dav.books();if(stop)return;Lifted(true);t=setTimeout(()=>{Lifted(false);enter(dav,again.username).catch(e=>{M(e.message);Door("form");Again(null);});},1600);return;}catch(e){if(stop)return;if(phaseOf(e,navigator.onLine)!=="offline"){M(e.message);Door("form");Again(null);return;}}
   t=setTimeout(attempt,5000);
  };
  t=setTimeout(attempt,online?3000:5000);return()=>{stop=true;clearTimeout(t);};
 },[again,online]);
 async function startHere(){await work(async()=>{
  const l=disk.current;await l.note({account:{kind:"here",id:crypto.randomUUID()},books:[{href:HERE,name:"On this device",writable:true}],prefs:look});
  navigator.storage?.persist?.().catch(()=>{});Door(null);Again(null);use(l);
 });}

 // Everybody from every address book that is shown.
 const cards=data.cards.filter(c=>!hidden.includes(bookOf(c))),contacts=cards.filter(x=>!x.group),groups=cards.filter(x=>x.group);
 const usable=c=>!c.readOnly;
 const books=data.books,open=books.filter(b=>b.writable),usual=open[0],file=books.find(b=>b.href===fileBook)||usual||books[0];
 // The open person is found again after every change, by path or, for a contact just created here, by its identifier.
 const selected=person&&cards.find(c=>!c.trashed&&(c.href===person||c.uid===person))||null,deciding=!!selected?.clash&&!draft;
 const locked=busy||!!draft||!!incoming||!!batch,editing=!!(draft||incoming||batch),pageOpen=editing||!!selected;
 const live=contacts.filter(c=>!c.trashed),current=live.filter(c=>!c.archived),count={all:current.length,favorites:current.filter(c=>c.favorite).length,archive:live.length-current.length,trash:contacts.length-live.length,groups:groups.length};
 const group=groups.find(g=>"g:"+g.href===filter),title=TITLES[filter]||group?.name||"Everyone";
 // Places that the bar on a phone does not list have their own way back.
 const parent=filter==="archive"||filter==="trash"?"all":filter.startsWith("g:")?"groups":null;
 const visible=listing(cards,{scope:filter,query:search,mode,sort}),jumps=sectionStarts(visible,sort);
 function go(id){SetSettings(false);Page(null);F(id);Mode("any");Person(null);SetShare(null);Choose(null);}
 function openPerson(c){if(c.trashed&&!c.group){Person(null);start(c);return;}SetShare(null);Fresh("");Person(c.href);}
 function back(){const row=visible.findIndex(c=>c.href===selected?.href);Person(null);SetShare(null);opened.current=row;}
 function jump(index,focus=true){const row=document.getElementById("directory-row-"+index);if(focus)row?.focus({preventScroll:true});row?.scrollIntoView({block:focus?"nearest":"start"});}
 function move(e){if(e.key!=="ArrowDown"&&e.key!=="ArrowUp")return;const all=[...e.currentTarget.querySelectorAll(".entry:not(:disabled)")],at=all.indexOf(document.activeElement);const next=all[at+(e.key==="ArrowDown"?1:-1)];if(at>=0&&next){e.preventDefault();next.focus();}}

 // Writing. Everything is saved on this device at once. Syncing sends it later.
 const now1=c=>{const found=mine().find(x=>x.href===c.href);if(!found)throw Error(c.name+" is not here any more. Another device deleted this contact.");return found;};
 async function write(old,raw){const {open}=await ledger.current.save(bookOf(old),raw,old);if(open)throw Error("This changed meanwhile. Look at it and try again.");}
 async function put(c,changes){await work(()=>write(c,makeCard({...c,...changes},c)));}
 const toTrash=c=>ask({title:"Move "+c.name+" to Trash?",text:"You can bring them back from Trash. Other contacts apps may still show them.",yes:"Move to Trash"});
 async function trash(c){if(await toTrash(c))put(c,{trashed:true});}
 function start(old,isGroup=false){
  Conflict(null);SetShare(null);E(old||null);
  const next=old?{...old}:{name:"",email:[],phone:[],org:"",note:"",nickname:"",title:"",websites:[],birthday:"",anniversary:"",favorite:false,archived:false,addresses:[],relationships:[],group:isGroup,members:[]};
  if(!old)Where(usual?.href||"");
  baseline.current=JSON.stringify(next);D(next);
 }
 function change(k,v){D(d=>({...d,[k]:v}));}
 const dirty=!!draft&&JSON.stringify(draft)!==baseline.current;
 const discard=()=>ask({title:"Discard your changes?",text:"What you changed here is not saved yet.",yes:"Discard",no:"Keep editing",danger:true});
 async function leave(){if(dirty&&!await discard())return false;opened.current="edited";D(null);E(null);Conflict(null);SetShare(null);return true;}
 // take: what was chosen, when the contact was changed in two places while it was being edited.
 async function saveDraft(take){await work(async()=>{
  if(!edit){
   if(!where)throw Error("There is no address book to save in.");
   const raw=makeCard(draft,null),uid=values(raw,"UID")[0];await ledger.current.save(where,raw,null);
   Fresh(uid);D(null);E(null);
   if(draft.archived){F("archive");Mode("any");Q("");}
   opened.current="edited";Person(uid);SetShare(null);
  }else{
   const saved=await ledger.current.save(bookOf(edit),makeCard(draft,edit),edit,take);
   if(saved.open){Conflict(saved);return;}
   if(!draft.group&&draft.archived!==!!edit.archived){F(draft.archived?"archive":"all");Mode("any");Q("");}
   opened.current="edited";Person(saved.href);D(null);E(null);Conflict(null);SetShare(null);
  }
 });}
 async function saveAsSecond(){await work(async()=>{const raw=asNew(makeCard(draft,edit));await ledger.current.save(bookOf(edit),raw,null);opened.current="edited";Person(values(raw,"UID")[0]);D(null);E(null);Conflict(null);SetShare(null);});}
 const settle=take=>work(()=>ledger.current.choose(selected.href,take)),both=()=>work(()=>ledger.current.keepBoth(selected.href));
 async function transfer(source,target,destination){await work(async()=>{const a=now1(source),b=target?now1(target):null,plan=transferPlan(a,b),href=b?bookOf(b):destination;if(!open.some(x=>x.href===href))throw Error("This address book can't be changed.");if(b)await write(b,makeCard(plan.data,b));else await ledger.current.save(href,makeCard(plan.data,null),null);D(null);E(null);SetShare(null);F("all");Mode("any");Q("");M(b?"Contact methods combined. Source retained.":destination===bookOf(source)?"Contact copy created.":"Contact copy created in destination address book.")});}
 async function removeEdited(){if(!await(edit.group?ask({title:"Delete the group "+edit.name+"?",text:"The people in it stay. You can't undo this.",yes:"Delete group",danger:true}):toTrash(edit)))return;work(async()=>{if(edit.group)await ledger.current.remove(edit);else{const c=now1(edit);await write(c,makeCard({...c,trashed:true},c));}D(null);E(null);SetShare(null);});}
 function restoreTrashed(){work(async()=>{const c=now1(edit);await write(c,makeCard({...c,trashed:false},c));D(null);E(null);F(edit.archived?"archive":"all");Mode("any");Q("")});}
 async function deleteTrashed(){if(await ask({title:"Delete "+edit.name+" for good?",text:"You can't undo this.",yes:"Delete",danger:true}))work(async()=>{await ledger.current.remove(edit);D(null);E(null)});}

 const shareFor=card=>({onStart:()=>SetShare({...shareDefaults}),onChange:SetShare,onSave:()=>saveShare(card),onCancel:()=>SetShare(null)});
 function saveShare(card){if(!share||!card||card.group)return;work(async()=>{saveFile([shareCard(card,share)],"text/vcard;charset=utf-8","GoreeCloud-Contact.vcf");SetShare(null);M("Selected contact fields exported. Keep the file private.");});}
 const inFile=()=>mine().filter(c=>bookOf(c)===file.href);
 async function downloadBook(){if(!await ask({title:"Export "+(file?.name||"this address book")+"?",text:"The file holds everyone in it, with groups, archived people, Trash and private notes. Anyone who gets the file can read it.",yes:"Export"}))return;await work(async()=>{saveFile([exportBook(inFile())],"text/vcard;charset=utf-8","GoreeCloud-Contacts.vcf");M("Export prepared. Keep the downloaded file private.");});}
 async function downloadEncrypted(password){await work(async()=>{const payload=await encryptedBook(inFile(),password);try{saveFile([payload],"application/octet-stream","GoreeCloud-Contacts.gccbackup");M("Encrypted backup prepared. Keep your passphrase separately.");if(account.kind==="here")await ledger.current.note({told:true});}finally{payload.fill(0);}});}
 async function previewRecovery(chosenFile,password,view){await work(async()=>{if(chosenFile.size<49||chosenFile.size>MAX_FILE)throw Error("Unsupported backup size.");const bytes=new Uint8Array(await chosenFile.arrayBuffer());let found;try{found=await unlockBackup(bytes,password);}finally{bytes.fill(0);}const here=inFile();view({data:found,plan:planBatch(found.contacts,here),groupPlans:previewGroups(found.groupCards,here)});});}
 // All of them or none. Who is here already is left alone.
 async function addAll(book,items){const plan=planBatch(items,mine().filter(c=>bookOf(c)===book.href)),names=await Promise.all(plan.ready.map(c=>importPath("",c.uid)));await ledger.current.saveAll(plan.ready.map((c,i)=>({book:book.href,raw:c.raw,old:null,file:names[i]})));return batchSummary({added:plan.ready.length,skipped:plan.skipped.length});}
 async function restoreMissing(ready){await work(async()=>{if(!withinRecoveryLimits(ready))throw Error("Unsupported recovery size.");const text=await addAll(file,ready);F("all");Mode("any");Q("");M(text);});}
 async function restoreGroup(plan){await work(async()=>{await ledger.current.save(file.href,verifyGroup(plan,inFile()).raw,null);F("groups");Mode("any");Q("");M("Group restored.");});}
 async function selectImport(e){const picked=e.target.files?.[0];e.target.value="";if(!picked)return;await work(async()=>{if(picked.size>IMPORT_LIMIT)throw Error("Unsupported vCard size (512 KiB maximum).");I({card:readCard(new Uint8Array(await picked.arrayBuffer())),into:usual});});}
 const planned=(items,into)=>SetBatch({items,into,plan:planBatch(items,mine().filter(c=>bookOf(c)===into.href))});
 async function selectBatch(e){const picked=e.target.files?.[0];e.target.value="";if(!picked)return;await work(async()=>{if(picked.size>BULK_LIMIT)throw Error("Unsupported import size (4 MiB maximum).");planned(readBatch(new Uint8Array(await picked.arrayBuffer())),usual);});}
 async function confirmBatch(){await work(async()=>{const {items,into}=batch,text=await addAll(into,items);SetBatch(null);F("all");Mode("any");Q("");M(text);});}
 async function confirmImport(){await work(async()=>{const {card,into}=incoming;assertImportNew(card,mine().filter(c=>bookOf(c)===into.href));await ledger.current.saveAll([{book:into.href,raw:card.raw,old:null,file:await importPath("",card.uid)}]);I(null);F("all");Mode("any");Q("");M("Contact imported.");});}
 const saveChanges=plan=>ledger.current.saveAll(plan.filter(x=>x.changed).map(x=>({book:bookOf(x.old),raw:makeCard(x.next,x.old),old:x.old})));
 async function applyManage(picked,action,target){await work(async()=>{
  const here=mine(),people=picked.map(now1),plan=action.startsWith("group-")?[groupPlan(people,now1(target),here.filter(c=>bookOf(c)===bookOf(target)),action)]:managePlan(people,here,action);
  await saveChanges(plan);Manage(null);M(manageSummary({changed:plan.filter(x=>x.changed).length,skipped:plan.filter(x=>!x.changed).length}));
 });}
 async function trashChosen(){const picked=visible.filter(c=>chosen.includes(c.href)&&usable(c));if(!await ask({title:"Move "+people(picked.length)+" to Trash?",text:"You can bring them back from Trash. Other contacts apps may still show them.",yes:"Move to Trash"}))return;
  work(async()=>{await saveChanges(picked.map(now1).map(old=>({old,next:{...old,trashed:true},changed:true})));Choose(null);M("Done: "+people(picked.length)+" in Trash.");});}

 // Everything that belongs to the person on the screen goes. The contacts themselves are removed by whoever calls this.
 function forget(){clearTimeout(flow.current.timer);flow.current.failed=0;client.current=null;use(null);Phase("idle");Problem("");Door(null);Again(null);Keep(true);SetSettings(false);Page(null);FileBook("");Manage(null);Choose(null);Fresh("");Conflict(null);D(null);E(null);SetShare(null);M("");Q("");F("all");Mode("any");I(null);SetBatch(null);Person(null);Look(LOOK);}
 async function signOut(){
  if(dirty&&!await discard())return;
  const l=ledger.current,here=account.kind==="here",left=l.waiting();
  if(here){if(!await ask({title:"Remove all contacts from this device?",text:people(live.length)+" and everything in Archived and Trash will be gone. There is no other copy. You can't undo this.",yes:"Remove all",danger:true}))return;}
  else if(left.length){
   const names=[...new Set(left.map(r=>values(r.raw,"FN")[0]))],who=names.length>4?names.slice(0,3).join(", ")+" and "+(names.length-3)+" more":names.join(names.length===2?" and ":", ");
   const pick=await ask({title:(left.length===1?"One change was":left.length+" changes were")+" not sent yet",text:who+". If you sign out now, "+(left.length===1?"this change is":"these changes are")+" lost. Everything else is safe in DAV.",choices:left.length===1?[["send","Send it first","primary"],["file","Save it in a file","tonal"],["lose","Sign out and lose it","danger plain"]]:[["send","Send them first","primary"],["file","Save them in a file","tonal"],["lose","Sign out and lose them","danger plain"]]});
   if(!pick)return;
   if(pick==="send"){if(client.current)run(true);else{SetSettings(true);Page("sync");}return;}
   if(pick==="file"){
    const kept=left.filter(r=>r.dirty==="save");if(kept.length)saveFile([kept.map(r=>r.raw).join("")],"text/vcard;charset=utf-8","GoreeCloud-Contacts-not-sent.vcf");
    const deleted=left.length-kept.length;
    if(!await ask({title:"Sign out now?",text:(kept.length?"The file with "+people(kept.length)+" is in your downloads. Keep it private. You can import it again later.":"")+(deleted?(kept.length?" ":"")+people(deleted)+" that you deleted will still be in DAV.":""),yes:"Sign out"}))return;
   }
  }
  await work(async()=>{await l.wipe();forget();});
 }

 untouched.current=()=>!client.current&&!again&&!busy&&!question&&!dirty&&!incoming&&!batch&&!manage&&!fragile&&!document.querySelector("form");
 // Closing the page or going back must not lose an unsaved draft without asking.
 useEffect(()=>{if(!dirty&&!fragile)return;const stop=e=>e.preventDefault();window.addEventListener("beforeunload",stop);return()=>window.removeEventListener("beforeunload",stop);},[dirty,fragile]);
 // The browser's Back button closes what is open before it leaves the app. The history entry holds no contact data.
 const layers=account?[question,draft,incoming,batch,manage,settings&&page&&phone(),settings,chosen,selected&&(phone()||deciding),parent&&phone()].filter(Boolean).length:door?1:0,layer=layers>0;
 useEffect(()=>{if(layer&&!history.state?.contactsLayer)history.pushState({contactsLayer:true},"");},[!!layer]);
 useEffect(()=>{
  const close=()=>{
   if(passBack.current){passBack.current=false;return;}
   if(!layer)return;
   const stay=()=>history.pushState({contactsLayer:true},"");
   if(question){stay();answer(false);return;}
   if(busy){stay();return;}
   if(!account){Door(null);Again(null);M("");return;}
   if(draft&&conflict){stay();Conflict(null);return;}
   // The page stays until the question is answered. After "Discard", its entry in the history goes too.
   if(draft&&dirty){stay();leave().then(left=>{if(left&&layers===1){passBack.current=true;history.back();}});return;}
   if(layers>1)stay();
   if(draft){leave();return;}
   if(incoming)I(null);else if(batch)SetBatch(null);else if(manage)Manage(null);else if(settings&&page&&phone())Page(null);else if(settings){SetSettings(false);Page(null);}
   else if(chosen)Choose(null);else if(selected)back();else go(parent);
  };
  window.addEventListener("popstate",close);return()=>window.removeEventListener("popstate",close);
 });
 // On a phone the list and the person are separate pages, so keyboard and screen-reader focus follows the page.
 useEffect(()=>{
  const from=opened.current;opened.current=null;
  if(draft&&!edit?.trashed||incoming||batch)heading.current?.focus({preventScroll:true});
  else if(typeof from==="number")document.getElementById("directory-row-"+from)?.focus();
  else if(selected&&!draft&&(from==="edited"||phone()))heading.current?.focus();
 },[selected?.href,!!draft,!!incoming,!!batch]);

 if(!account)return door==="closed"?<ClosedFile back={lifted} canKeep={!!disk.current} onHere={startHere} onCancel={()=>{Again(null);Lifted(false);Door("form");}}/>
  :<Welcome known={known} busy={busy} msg={msg} form={door==="form"} keep={keep&&!!disk.current} canKeep={!!disk.current} onKeep={Keep} onForm={on=>{M("");Door(on?"form":null);}} onLogin={login} onHere={startHere}/>;

 const synced=account.kind==="dav",loading=synced&&!data.last&&!data.cards.length&&phase==="running",state=synced?stateOf({phase,problem,waiting:data.waiting,open:data.cards.filter(c=>c.clash||c.refused).length,last:data.last,auto:data.auto}):null,canSignIn=synced&&!client.current&&phase!=="running";
 const twice=synced?cards.filter(c=>c.clash):[],stuck=synced&&held(phase);
 const subtitle=loading?"Getting your contacts"+(moved?.all?", "+moved.done+" of "+moved.all:""):visible.length+(filter==="groups"?visible.length===1?" group":" groups":visible.length===1?" person":" people");
 const picked=chosen?visible.filter(c=>chosen.includes(c.href)):[];
 const color=draft&&!edit?.trashed?draft.uid?tint(draft):5:selected&&!editing?tint(selected):null,letter=draft&&!edit?.trashed?draft.name?sectionLabel(draft.name):null:selected&&!editing?sectionLabel(selected.name):null;
 const tabLetters=letter&&!jumps.some(([l])=>l===letter)&&jumps.length?[...jumps,[letter,0]].sort(([a],[b])=>a.localeCompare(b)):jumps;
 const frozen=!!selected&&!usable(selected);
 const nav=(id,icon,n)=><button type="button" className="nav" key={id} title={TITLES[id]} aria-current={!settings&&filter===id?"page":undefined} disabled={locked||!!manage} onClick={()=>go(id)}><Icon name={icon}/><span>{TITLES[id]}</span>{n>0&&<small aria-hidden="true">{n}</small>}</button>;
 const setPage=page||"sync";
 return <main className="signed-in" data-syncing={synced&&(phase==="running"||data.waiting>0)||undefined} data-page={manage||settings||pageOpen?"detail":"list"}>
 <div className="rail"><div className="identity"><img className="brand-icon" src="/assets/contacts-icon.svg" alt="" width="38" height="38"/><h1>Contacts</h1></div><nav aria-label="Contacts">
  {nav("all","contacts",count.all)}{nav("favorites","star",count.favorites)}{nav("groups","users",count.groups)}{nav("archive","archive",count.archive)}
  <span className="spacer"/>{nav("trash","trash",count.trash)}
  <button type="button" className="nav" title="Settings" aria-current={settings?"page":undefined} disabled={locked||!!manage} onClick={()=>{Choose(null);SetSettings(true);}}><Icon name="settings"/><span>Settings</span></button></nav></div>
 <nav className="bar" aria-label="Main">{[["all","contacts","People"],["favorites","star","Favorites"],["groups","users","Groups"]].map(([id,icon,name])=><button type="button" key={id} aria-current={!settings&&filter===id?"page":undefined} disabled={locked||!!manage} onClick={()=>go(id)}><Icon name={icon}/>{name}</button>)}<button type="button" aria-current={settings?"page":undefined} disabled={locked||!!manage} onClick={()=>{Choose(null);Page(null);SetSettings(true);}}><Icon name="settings"/>Settings</button></nav>
 {msg&&<p role="alert" className="notice">{msg}</p>}{busy&&<p role="status">Working…</p>}
 {settings?<div className={"settings"+(page?" on-page":"")}><section className="settings-nav" aria-label="Settings"><h2>Settings</h2><ul>{PAGES.map(([id,name,icon])=><li key={id}><button type="button" className="nav" aria-current={setPage===id?"page":undefined} disabled={busy} onClick={()=>Page(id)}><Icon name={icon}/><span>{name}</span></button></li>)}</ul></section>
 <section className="settings-panel" key={setPage} aria-label={PAGES.find(([id])=>id===setPage)[1]}><header className="settings-head"><IconButton icon="arrow-left" label="Back to Settings" className="narrow-only" onClick={()=>Page(null)}/><h2>{PAGES.find(([id])=>id===setPage)[1]}</h2></header>
  {setPage==="sync"&&<SyncPage account={account} data={data} state={state} hidden={hidden} busy={busy} auto={data.auto} kept={ledger.current.kept} known={known} canSignIn={canSignIn} running={phase==="running"} onHide={(href,off)=>wear({hidden:off?[...hidden,href]:hidden.filter(x=>x!==href)})} onSync={()=>run(true)} onAuto={auto=>work(()=>ledger.current.note({auto}))} onLogin={login} onOut={signOut} onBackup={()=>Page("files")}/>}
  {setPage==="look"&&<><div className="field-grid"><label>Theme<select value={theme} onChange={e=>wear({theme:e.target.value})}><option value="auto">Follow system</option><option value="light">Light</option><option value="dark">Dark</option></select></label><label>Sort by<select value={sort} onChange={e=>Sort(e.target.value)}><option value="name">Name A–Z</option><option value="reverse">Name Z–A</option><option value="org">Organization</option></select></label></div>
   <Switch label="Show photos in the list" checked={showPhotos} onChange={e=>wear({photos:e.target.checked})}/><Switch label="Show details under names" checked={showDetails} onChange={e=>wear({details:e.target.checked})}/><Switch label="Compact list" checked={compact} onChange={e=>wear({compact:e.target.checked})}/></>}
  {setPage==="same"&&<div className="setting"><div><strong>Possible duplicates</strong><p>People who share a phone number or email address. Nothing is merged by itself.</p></div><button type="button" aria-label="Review possible duplicates" disabled={busy} onClick={()=>{go("all");Mode("duplicates");Q("");}}>Review</button></div>}
  {setPage==="files"&&(file?<>{books.length>1&&<label className="book-choice">Address book<select value={file.href} disabled={busy} onChange={e=>FileBook(e.target.value)}>{books.map(b=><option key={b.href} value={b.href}>{b.name}</option>)}</select></label>}<BackupPanel key={file.href} bookName={file.name} disabled={busy} onExport={downloadEncrypted}/>{open.includes(file)?<RecoveryPanel key={"recovery:"+file.href} bookName={file.name} disabled={busy} onPreview={previewRecovery} onRestore={restoreMissing} onGroup={restoreGroup}/>:<p className="quiet">Nothing can be brought back into {file.name} right now, because it can't be changed.</p>}<div className="setting"><div><strong>Plain export</strong><p>Every contact in one readable file. Keep it somewhere private.</p></div><button type="button" aria-label="Export address book" disabled={busy} onClick={downloadBook}>Export</button></div></>:<p className="nothing">There is no address book yet.</p>)}
  {setPage==="privacy"&&<ul className="plain-text"><li>{ledger.current.kept?"Your contacts are kept on this device, encrypted. In a browser the key lies beside them, so somebody who copies your whole browser profile could open them. Lock your device.":"Nothing is kept on this device. Your contacts are gone from it when you close this page."}</li><li>Your password is never kept. After you close Contacts, you sign in again to sync.</li><li>{synced?"Signing out removes everything from this device. Your contacts stay in GoreeCloud DAV.":"Without an account nothing leaves this device."}</li><li>Photos are never loaded from other websites.</li><li>A web page can't block screenshots.</li></ul>}
  {setPage==="ai"&&<p className="lead">Contacts has no AI feature yet. Nothing about your contacts is sent to an AI service.</p>}
  {setPage==="help"&&<About newer={newer} onNewer={async()=>{if(!dirty||await discard())startNewVersion();}}/>}</section></div>
 :manage?<ManagePanel cards={manage.cards} groups={groups.filter(usable)} first={manage.first} busy={busy} onCancel={()=>Manage(null)} onApply={applyManage}/>
 :<div className={"workspace"+(color===null?"":" tinted tint-"+color)}><section className={"list-pane directory-panel"+(compact?" compact-directory":"")+(editing?" locked":"")} aria-label={title}>
  <header className="list-head">{parent&&<IconButton icon="arrow-left" label={"Back to "+TITLES[parent]} className="narrow-only" disabled={locked} onClick={()=>go(parent)}/>}<div className="list-title"><h2>{title}</h2><p><span>{subtitle}</span><span aria-live="polite" className="sr-only">{state&&phase!=="running"?state.title+(state.text?". "+state.text:""):""}</span></p></div>
   <Menu icon="more" label="More" disabled={locked}>
    {synced&&<button type="button" disabled={phase==="running"} onClick={()=>canSignIn?(SetSettings(true),Page("sync")):run(true)}><Icon name={canSignIn?"key":"refresh-cw"}/>{canSignIn?"Sign in to sync":"Sync now"}</button>}
    <button type="button" className="narrow-only" onClick={()=>go("archive")}><Icon name="archive"/>Archived</button><button type="button" className="narrow-only" onClick={()=>go("trash")}><Icon name="trash"/>Trash</button>
    <button type="button" disabled={!visible.length||filter==="groups"||filter==="trash"} onClick={()=>{Person(null);Choose([]);}}><Icon name="check"/>Choose several</button>
    <button type="button" disabled={!cards.length||!availableActions(visible).length} onClick={()=>{Person(null);Manage({cards:visible.filter(c=>usable(c)&&manageActions.some(([id])=>manageEligible(c,id)))})}}><Icon name="list-checks"/>Manage contacts</button>
    <button type="button" disabled={!open.length} onClick={()=>{go("groups");start(null,true)}}><Icon name="users"/>New group</button><hr/>
    <label className="menu-file"><Icon name="upload"/>Import one contact<input type="file" accept=".vcf,text/vcard,text/x-vcard" disabled={!usual||locked} id="single-file" onChange={selectImport}/></label>
    <label className="menu-file"><Icon name="upload"/>Import several contacts<input type="file" accept=".vcf,text/vcard,text/x-vcard" disabled={!usual||locked} id="bulk-file" onChange={selectBatch}/></label>
    <button type="button" disabled={!file} onClick={downloadBook}><Icon name="download"/>Export address book</button>
   </Menu>
   {filter==="groups"?<button type="button" className="primary round-on-phone" aria-label="New group" disabled={!open.length||locked} onClick={()=>start(null,true)}><Icon name="plus"/><span>New</span></button>:<button type="button" className="primary round-on-phone" aria-label="New contact" disabled={!open.length||locked} onClick={()=>{go("all");start(null)}}><Icon name="plus"/><Icon name="user-plus"/><span>New</span></button>}</header>
  {chosen?<div className="chosen" role="group" aria-label="With the chosen people"><strong aria-live="polite">{picked.length} chosen</strong>
    <IconButton icon="users" label="Add the chosen to a group" disabled={busy||!picked.length||!groups.length} onClick={()=>{const c=picked.filter(usable);Choose(null);Manage({cards:visible.filter(usable),first:{ids:c.map(x=>x.href),action:"group-add"}});}}/>
    <IconButton icon="trash" label="Move the chosen to Trash" disabled={busy||!picked.some(usable)} onClick={trashChosen}/><IconButton icon="close" label="Choose nobody" disabled={busy} onClick={()=>Choose(null)}/></div>
  :<div className="search-row"><label className="search"><Icon name="search"/><span className="sr-only">Search contacts</span><input type="search" value={search} onChange={e=>Q(e.target.value)} placeholder="Search"/></label>
   <Menu icon="sliders-horizontal" label="Sort and filter" disabled={locked}>
    <label>Sort<select value={sort} onChange={e=>Sort(e.target.value)}><option value="name">Name A–Z</option><option value="reverse">Name Z–A</option><option value="org">Organization</option></select></label>
    <label>Show<select value={mode} disabled={filter==="groups"||filter==="trash"} onChange={e=>Mode(e.target.value)}><option value="any">All entries</option><option value="phone">With phone</option><option value="email">With email</option><option value="duplicates">Possible duplicates ({duplicatePaths(cards).size})</option></select></label>
    {jumps.length>1&&<label>Jump to section<select value="" onChange={e=>{const index=Number(e.target.value);if(e.target.value!==""&&Number.isInteger(index)&&index>=0&&index<visible.length)jump(index);}}><option value="">Choose a letter</option>{jumps.map(([l,index])=><option key={l} value={index}>{l}</option>)}</select></label>}
   </Menu></div>}
  {mode!=="any"&&<button type="button" className="chip" disabled={locked} onClick={()=>Mode("any")}>{({phone:"With phone",email:"With email",duplicates:"Possible duplicates"})[mode]}<Icon name="close"/><span className="sr-only">Show all entries</span></button>}
  {twice.length>0&&!chosen&&<Strip icon="users" title={twice.length===1?twice[0].name+" was changed twice":twice.length+" people were changed twice"} text="Both versions are kept until you choose." tone="bad"><button type="button" disabled={locked} onClick={()=>openPerson(twice[0])}>Choose</button></Strip>}
  {state&&!loading&&!chosen&&<Strip {...state} quiet={phase==="running"||phase==="idle"}>{phase==="signin"&&<button type="button" disabled={locked} onClick={()=>{SetSettings(true);Page("sync");}}>Sign in</button>}{(phase==="silent"||phase==="trouble")&&<IconButton icon="refresh-cw" label="Try again now" onClick={()=>run(true)}/>}</Strip>}
  {!synced&&!data.told&&live.length>0&&!chosen&&<Strip icon="smartphone" title="Only on this device" text="If it is lost, or the browser's data is cleared, they are gone."><button type="button" disabled={locked} onClick={()=>{SetSettings(true);Page("files");}}>Back up</button><IconButton icon="close" label="Understood" onClick={()=>ledger.current.note({told:true})}/></Strip>}
  <div className="list-scroll" onKeyDown={move}>
   {mode==="duplicates"&&filter!=="groups"&&<p className="quiet">Shared phone numbers or emails are possible matches, not proof of duplicates. Review individually; no automatic merge.</p>}
   {loading?<Leafing moved={moved?.done||0} onAgain={restart}/>:!visible.length&&<p className="nothing">{search||mode!=="any"?"No matching entries.":synced&&!data.last?"Your contacts come as soon as Contacts reaches DAV.":filter==="all"?"Nobody is here yet.":"Nothing is here."}</p>}
   {sections(visible,sort).map(({label,items})=><section key={label+items[0].index} aria-label={label||undefined}>{label&&<h3>{label}</h3>}<ul>{items.map(({card:c,index})=>{const on=chosen?.includes(c.href);return <li key={c.href}><button type="button" id={"directory-row-"+index} className={"entry"+(on?" picked":"")} aria-current={!chosen&&c.href===selected?.href?"true":undefined} aria-pressed={chosen?!!on:undefined} disabled={locked} onClick={()=>chosen?Choose(on?chosen.filter(x=>x!==c.href):[...chosen,c.href].slice(0,MANAGE_LIMIT)):openPerson(c)}>{on?<span className="avatar tick" aria-hidden="true"><Icon name="check"/></span>:<Avatar card={c} show={showPhotos}/>}<span><strong>{c.name}</strong>{(c.group||showDetails)&&<small>{primaryLine(c)}</small>}</span>{synced&&(c.waiting&&stuck||c.refused||c.clash)&&<span className={"waits"+(c.refused||c.clash?" bad":"")}><Icon name={c.refused||c.clash?"triangle-alert":"arrow-up"}/><span className="sr-only">{c.clash?"Changed twice":c.refused?"Not taken by DAV":"Waits to be sent"}</span></span>}{c.favorite&&!c.group&&<><Icon name="star" solid/><span className="sr-only">Favorite</span></>}</button></li>})}</ul></section>)}
  </div>{jumps.length>2&&<LetterStrip jumps={jumps} onJump={jump}/>}</section>
 {jumps.length>0?<LetterTabs key={fresh} jumps={tabLetters} current={letter} onJump={jump}/>:<div className="tabs"/>}
 <div className={"pane"+(fresh&&selected?.uid===fresh?" fresh":"")}>{!editing&&(deciding?<WhichOne key={selected.href} card={selected} choice={ledger.current.choices(selected.href)} at={selected.at} busy={busy} heading={heading} onKeep={settle} onBoth={both} onCancel={back}/>:selected?<PersonView key={selected.href} card={selected} cards={cards} groups={groups} busy={busy} frozen={frozen} showPhotos={showPhotos} share={share} heading={heading} onBack={back} onEdit={()=>start(selected,selected.group)} onFavorite={()=>put(selected,{favorite:!selected.favorite})} onArchive={()=>put(selected,{archived:!selected.archived})} onTrash={()=>trash(selected)} onOpen={openPerson} onGroup={g=>go("g:"+g.href)} shareProps={shareFor(selected)}
    note={frozen?"This address book is read only for you.":null} state={synced?personState(selected,phase):null}/>
  :<div className="empty"><Icon name="contacts"/><p>{count.all?"Choose someone to see their details.":!synced||data.last?"Add your first contact with the button above the list.":""}</p></div>)}
 {batch&&<BatchPreview batch={batch} bookName={batch.into.name} busy={busy} heading={heading} onConfirm={confirmBatch} onCancel={()=>SetBatch(null)} books={open} into={batch.into.href} onInto={href=>planned(batch.items,open.find(b=>b.href===href))}/>}
 {incoming&&<ImportPreview card={incoming.card} bookName={incoming.into.name} busy={busy} heading={heading} onConfirm={confirmImport} onCancel={()=>I(null)} books={open} into={incoming.into.href} onInto={href=>I(v=>({...v,into:open.find(b=>b.href===href)}))}/>}
 {draft&&(edit?.trashed&&!edit.group?<TrashedContact card={edit} busy={busy||!usable(edit)} heading={heading} onRestore={restoreTrashed} onCancel={leave} onDelete={deleteTrashed}/>
  :conflict?<WhichOne card={edit} choice={conflict} at={Date.now()} busy={busy} heading={heading} onKeep={saveDraft} onBoth={saveAsSecond} onCancel={()=>Conflict(null)}/>
  :<Editor draft={draft} edit={edit} contacts={contacts.filter(c=>bookOf(c)===(edit?bookOf(edit):where)).sort(byName)} cards={cards.filter(usable)} books={open} busy={busy} share={share} shareProps={shareFor(edit)} heading={heading} change={change} onSubmit={()=>saveDraft()} onCancel={leave} onPhoto={e=>{const picture=e.target.files?.[0];e.target.value="";if(picture)work(async()=>change("photoEdit",await selectPhoto(picture)))}} onTransfer={transfer} onRemove={removeEdited}
    where={{missing:!edit&&!where,choice:!edit&&<SaveIn value={where} books={open} busy={busy} onChange={href=>{Where(href);if(draft.group)change("members",[]);}}/>}}/>)}</div></div>}
 {question&&<Question key={question.title} {...question} onAnswer={answer}/>}</main>;
}
// The list opens from the device. Only after that the network is asked for anything.
keepUpToDate();
openStore().then(first=>createRoot(document.getElementById("root")).render(<App first={first}/>));
