import {transferPlan,verifyTransfer,verifyDestination} from "./transfer.js";
import {MANAGE_LIMIT,manageActions,manageEligible,availableActions,managePlan,executeManage,manageSummary} from "./bulk-manage.js";
import {groupPlan} from "./group-membership.js";
import {initialRead,startRead,finishRead,failRead,readLabel,shortRead,autoDue} from "./read-status.js";
import React,{useState as S,useEffect,useRef} from "react";
import {createRoot} from "react-dom/client";
import {Dav,NotAnswering,RevisionConflict,typedOrigin,knownServer,byName} from "./dav.js";
import {makeCard,values,primaryLine} from "./cards.js";
import {exportBook,encryptedBook} from "./export.js";
import {unlockBackup,MAX_FILE,withinRecoveryLimits} from "./backup-recovery.js";
import {previewGroups} from "./group-recovery.js";
import {duplicatePaths,sections,sectionStarts,sectionLabel} from "./directory.js";
import {readCard,IMPORT_LIMIT} from "./import.js";
import {readBatch,BULK_LIMIT,planBatch,batchSummary,outcome} from "./bulk.js";
import {shareCard,shareDefaults} from "./share.js";
import {selectPhoto} from "./photo.js";
import {tint} from "./person.js";
import {bookOf,listing} from "./book.js";
import {Avatar,Icon,IconButton,Menu,Question} from "./ui.jsx";
import {PersonView} from "./person.jsx";
import {Editor,Switch} from "./editor.jsx";
import {About,BackupPanel,BatchPreview,ImportPreview,ManagePanel,RecoveryPanel,TrashedContact} from "./panels.jsx";
import {DavSettings,LetterStrip,LetterTabs,SaveIn,SignInForm} from "./dav.jsx";
import "./style.css";
const NOTHING={books:[],cards:[],read:initialRead()},TITLES={all:"Everyone",favorites:"Favorites",archive:"Archived",trash:"Trash",groups:"Groups"};
const PAGES=[["dav","GoreeCloud DAV","contacts"],["look","Look","palette"],["same","Possible duplicates","users"],["files","Backup and files","archive"],["privacy","Privacy","lock"],["ai","AI","sparkle"],["help","Help and problem reports","circle-question"]];
const phone=()=>window.matchMedia("(max-width: 719px)").matches;
function saveFile(parts,type,name){const url=URL.createObjectURL(new Blob(parts,{type})),a=document.createElement("a");a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function App(){
 // The DAV that the gateway names: undefined while asking, null when it does not say, and then the person types the address.
 const [known,Known]=S(undefined);
 useEffect(()=>{knownServer().then(Known);},[]);
 // link: the sign-in. data: what was read. The reference always holds the newest, also in the middle of a task.
 const [link,Link]=S(null),[data,Data]=S(NOTHING),store=useRef(NOTHING);
 function keep(next){store.current=next;Data(next);}
 const [hidden,Hidden]=S([]),[fileBook,FileBook]=S(""),[where,Where]=S("");
 const [search,Q]=S(""),[filter,F]=S("all"),[edit,E]=S(null),[draft,D]=S(null),[msg,M]=S(""),[busy,U]=S(false),[newBook,N]=S("");
 const [autoRefresh,AutoRefresh]=S(false),[manage,Manage]=S(null),[chosen,Choose]=S(null),[fresh,Fresh]=S("");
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

 // Reading. When DAV fails, what was read before stays on the screen and can't be changed until it answers again.
 async function readAll(client,only=null){
  const before=store.current;keep({...before,read:startRead(before.read,"dav")});
  try{
   const books=only?before.books:await client.books(),found=[];
   for(const b of only?books.filter(b=>only.includes(b.href)):books)found.push(...(await client.list(b.href)).map(c=>({...c,readOnly:!b.writable})));
   keep({books,cards:[...(only?before.cards.filter(c=>!only.includes(bookOf(c))):[]),...found],read:finishRead(store.current.read,Date.now())});
  }catch(e){keep({...before,away:e instanceof NotAnswering,read:failRead(store.current.read)});throw e;}
 }
 const refresh=()=>readAll(link.client);
 // After a change only the address books that it touched are read again.
 const touch=targets=>readAll(link.client,[...new Set(targets.map(t=>t.href.endsWith("/")?t.href:bookOf(t)))]);
 const read=data.read,away=read.phase==="failed",usable=c=>!away&&!c.readOnly;
 useEffect(()=>{
   if(!autoRefresh||!link||busy||question||settings||draft||incoming||batch||manage||chosen||search||read.phase!=="ready")return;
   const tick=()=>{
     if(document.visibilityState!=="visible"||!document.hasFocus()||document.activeElement?.matches("input,textarea,select,[contenteditable=true]")||inFlight.current||!autoDue(read,Date.now()))return;
     work(refresh);
   };
   const timer=setInterval(tick,5000);
   return()=>clearInterval(timer);
 },[autoRefresh,link,busy,!!question,settings,draft,incoming,batch,manage,chosen,search,read]);
 async function login(server,username,password,clear){await work(async()=>{
  const client=new Dav(known?server:typedOrigin(server),username,password);clear();
  keep({...NOTHING,books:await client.books()});Link({client,user:username});await readAll(client);
 });}

 // Everybody from every address book that is shown.
 const cards=data.cards.filter(c=>!hidden.includes(bookOf(c))),contacts=cards.filter(x=>!x.group),groups=cards.filter(x=>x.group);
 const books=data.books,open=away?[]:books.filter(b=>b.writable),usual=open[0],file=books.find(b=>b.href===fileBook)||usual||books[0];
 // The open person is found again after every read, by path or, for a contact just created here, by its identifier.
 const selected=person&&cards.find(c=>!c.trashed&&(c.href===person||c.uid===person))||null;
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

 // Writing. Nothing is tried again by itself after a failure.
 async function write(old,raw){await link.client.save(bookOf(old),raw,old);await touch([old]);}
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
 async function saveDraft(){await work(async()=>{
  if(conflict)return;
  if(!edit){
   if(!where)throw Error("There is no address book to save in.");
   const raw=makeCard(draft,null),uid=values(raw,"UID")[0];await link.client.save(where,raw,null);
   Fresh(uid);D(null);E(null);
   if(draft.archived){F("archive");Mode("any");Q("");}
   opened.current="edited";Person(uid);SetShare(null);await touch([{href:where}]);
  }else{
   try{await link.client.save(bookOf(edit),makeCard(draft,edit),edit);}catch(e){if(!(e instanceof RevisionConflict))throw e;Conflict({checked:false,latest:null});return;}
   if(!draft.group&&draft.archived!==!!edit.archived){F(draft.archived?"archive":"all");Mode("any");Q("");}
   opened.current="edited";Person(edit.href);D(null);E(null);SetShare(null);await touch([edit]);
  }
 });}
 const latest=c=>link.client.list(bookOf(c));
 async function checkServer(){await work(async()=>{const matches=(await latest(edit)).filter(c=>c.href===edit.href&&c.uid===edit.uid&&c.group===edit.group&&!c.trashed&&c.etag);Conflict({checked:true,latest:matches.length===1?matches[0]:null});});}
 async function transfer(source,target,destination){await work(async()=>{const a=verifyTransfer(source,await latest(source)),b=target?verifyTransfer(target,await latest(target)):null,plan=transferPlan(a,b),href=b?bookOf(b):verifyDestination(destination,await link.client.books());await link.client.save(href,makeCard(plan.data,b),b);D(null);E(null);SetShare(null);F("all");Mode("any");Q("");await touch([{href}]);M(b?"Contact methods combined. Source retained.":destination===bookOf(source)?"Contact copy created.":"Contact copy created in destination address book.")});}
 async function removeEdited(){if(!await(edit.group?ask({title:"Delete the group "+edit.name+"?",text:"The people in it stay. You can't undo this.",yes:"Delete group",danger:true}):toTrash(edit)))return;work(async()=>{if(edit.group)await link.client.remove(bookOf(edit),edit);else await link.client.save(bookOf(edit),makeCard({...edit,trashed:true},edit),edit);D(null);E(null);SetShare(null);await touch([edit]);});}
 function restoreTrashed(){work(async()=>{await link.client.save(bookOf(edit),makeCard({...edit,trashed:false},edit),edit);D(null);E(null);F(edit.archived?"archive":"all");Mode("any");Q("");await touch([edit])});}
 async function deleteTrashed(){if(await ask({title:"Delete "+edit.name+" for good?",text:"You can't undo this.",yes:"Delete",danger:true}))work(async()=>{await link.client.remove(bookOf(edit),edit);D(null);E(null);await touch([edit])});}

 const shareFor=card=>({onStart:()=>SetShare({...shareDefaults}),onChange:SetShare,onSave:()=>saveShare(card),onCancel:()=>SetShare(null)});
 function saveShare(card){if(!share||!card||card.group)return;work(async()=>{saveFile([shareCard(card,share)],"text/vcard;charset=utf-8","GoreeCloud-Contact.vcf");SetShare(null);M("Selected contact fields exported. Keep the file private.");});}
 async function downloadBook(){if(!await ask({title:"Export "+(file?.name||"this address book")+"?",text:"The file holds everyone in it, with groups, archived people, Trash and private notes. Anyone who gets the file can read it.",yes:"Export"}))return;await work(async()=>{saveFile([exportBook(await link.client.list(file.href))],"text/vcard;charset=utf-8","GoreeCloud-Contacts.vcf");M("Export prepared. Keep the downloaded file private.");});}
 async function downloadEncrypted(password){await work(async()=>{const payload=await encryptedBook(await link.client.list(file.href),password);try{saveFile([payload],"application/octet-stream","GoreeCloud-Contacts.gccbackup");M("Encrypted backup prepared. Keep your passphrase separately.");}finally{payload.fill(0);}});}
 async function previewRecovery(chosenFile,password,view){await work(async()=>{if(chosenFile.size<49||chosenFile.size>MAX_FILE)throw Error("Unsupported backup size.");const bytes=new Uint8Array(await chosenFile.arrayBuffer());let found;try{found=await unlockBackup(bytes,password);}finally{bytes.fill(0);}const now=await link.client.list(file.href);view({data:found,plan:planBatch(found.contacts,now),groupPlans:previewGroups(found.groupCards,now)});});}
 const after=async(target,text)=>{try{await touch([target]);M(text);}catch{M(text+" The list couldn't be updated. Refresh to see the result.");}};
 async function restoreMissing(ready){await work(async()=>{if(!withinRecoveryLimits(ready))throw Error("Unsupported recovery size.");const result=await link.client.importBatch(file.href,ready);F("all");Mode("any");Q("");await after(file,batchSummary(result));});}
 async function restoreGroup(plan){await work(async()=>{await link.client.restoreGroup(file.href,plan);F("groups");Mode("any");Q("");await after(file,"Group restored and verified.");});}
 async function selectImport(e){const picked=e.target.files?.[0];e.target.value="";if(!picked)return;await work(async()=>{if(picked.size>IMPORT_LIMIT)throw Error("Unsupported vCard size (512 KiB maximum).");I({card:readCard(new Uint8Array(await picked.arrayBuffer())),into:usual});});}
 const planned=async(items,into)=>SetBatch({items,into,plan:planBatch(items,await link.client.list(into.href))});
 async function selectBatch(e){const picked=e.target.files?.[0];e.target.value="";if(!picked)return;await work(async()=>{if(picked.size>BULK_LIMIT)throw Error("Unsupported import size (4 MiB maximum).");await planned(readBatch(new Uint8Array(await picked.arrayBuffer())),usual);});}
 async function confirmBatch(){await work(async()=>{const {items,into}=batch;SetBatch(null);const result=await link.client.importBatch(into.href,items);F("all");Mode("any");Q("");await after(into,batchSummary(result));});}
 async function confirmImport(){await work(async()=>{const {card,into}=incoming;await link.client.importCard(into.href,card);I(null);F("all");Mode("any");Q("");await touch([into]);M("Contact imported.");});}
 async function applyManage(picked,action,target){await work(async()=>{
  Manage(null);const all=[];for(const c of picked.filter((c,i)=>picked.findIndex(x=>bookOf(x)===bookOf(c))===i))all.push([c,await latest(c)]);
  const mine=([c])=>picked.filter(x=>bookOf(x)===bookOf(c));
  const plan=action.startsWith("group-")?[groupPlan(picked,target,all[0][1],action)]:all.flatMap(part=>managePlan(mine(part),part[1],action));
  const result=await executeManage(plan,step=>link.client.save(bookOf(step.old),makeCard(step.next,step.old),step.old)),text=manageSummary(result);
  try{await touch(picked);M(text);}catch{M(text+" The list couldn't be updated. Refresh to see the result.");}
 });}
 async function trashChosen(){const picked=visible.filter(c=>chosen.includes(c.href));if(!await ask({title:"Move "+picked.length+(picked.length===1?" person":" people")+" to Trash?",text:"You can bring them back from Trash. Other contacts apps may still show them.",yes:"Move to Trash"}))return;
  work(async()=>{const plan=picked.filter(usable).map(old=>({old,next:{...old,trashed:true},changed:true})),result=await executeManage(plan,step=>link.client.save(bookOf(step.old),makeCard(step.next,step.old),step.old));Choose(null);await touch(plan.map(x=>x.old));M(outcome(picked.length===1?"1 person in Trash":result.unconfirmed?result.changed+" changed":picked.length+" people in Trash",0,result.unconfirmed,"changed",result.notAttempted));});}
 async function signOut(){if(dirty&&!await discard())return;keep(NOTHING);Link(null);SetSettings(false);Page(null);Hidden([]);FileBook("");AutoRefresh(false);Manage(null);Choose(null);Fresh("");Conflict(null);D(null);E(null);SetShare(null);M("");Q("");F("all");Mode("any");Sort("name");I(null);SetBatch(null);Person(null);Theme("auto");ShowPhotos(true);ShowDetails(true);Compact(false);}

 // Closing the page or going back must not lose an unsaved draft without asking.
 useEffect(()=>{if(!dirty)return;const stop=e=>e.preventDefault();window.addEventListener("beforeunload",stop);return()=>window.removeEventListener("beforeunload",stop);},[dirty]);
 // The browser's Back button closes what is open before it leaves the app. The history entry holds no contact data.
 const layers=link?[question,draft,incoming,batch,manage,settings&&page&&phone(),settings,chosen,selected&&phone(),parent&&phone()].filter(Boolean).length:0,layer=layers>0;
 useEffect(()=>{if(layer&&!history.state?.contactsLayer)history.pushState({contactsLayer:true},"");},[!!layer]);
 useEffect(()=>{
  const close=()=>{
   if(passBack.current){passBack.current=false;return;}
   if(!layer)return;
   const again=()=>history.pushState({contactsLayer:true},"");
   if(question){again();answer(false);return;}
   if(busy){again();return;}
   // The page stays until the question is answered. After "Discard", its entry in the history goes too.
   if(draft&&dirty){again();leave().then(left=>{if(left&&layers===1){passBack.current=true;history.back();}});return;}
   if(layers>1)again();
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

 if(!link)return <main className="signed-out"><div className="book-page"><header className="welcome"><img className="brand-icon" src="/assets/contacts-icon.svg" alt="" width="112" height="112"/><h1>Contacts</h1><p>Open your address book.</p></header>
  <div className="doors">{msg&&<p role="alert" className="notice">{msg}</p>}{busy&&<p role="status">Working…</p>}
  <section aria-label="Sign in"><SignInForm server={known} ask={known===null} busy={busy||known===undefined} onLogin={login}/><p className="quiet">Use a device password that you made for this app in GoreeCloud DAV, not the one of your account. It stays in this browser tab and goes only to {known?<strong>{known.slice(8)}</strong>:"the DAV you name here"}.</p></section></div></div>
  <div className="thumb-index" aria-hidden="true">{[..."ABCDEFGH"].map((l,i)=><span key={l} className={"tint-"+[0,1,2,3,4,5,0,1][i]}>{l}</span>)}</div></main>;

 const subtitle=visible.length+(filter==="groups"?visible.length===1?" group":" groups":visible.length===1?" person":" people");
 const picked=chosen?visible.filter(c=>chosen.includes(c.href)):[];
 const color=draft&&!edit?.trashed?draft.uid?tint(draft):5:selected&&!editing?tint(selected):null,letter=draft&&!edit?.trashed?draft.name?sectionLabel(draft.name):null:selected&&!editing?sectionLabel(selected.name):null;
 const tabLetters=letter&&!jumps.some(([l])=>l===letter)&&jumps.length?[...jumps,[letter,0]].sort(([a],[b])=>a.localeCompare(b)):jumps;
 const frozen=!!selected&&!usable(selected);
 const nav=(id,icon,n)=><button type="button" className="nav" key={id} title={TITLES[id]} aria-current={!settings&&filter===id?"page":undefined} disabled={locked||!!manage} onClick={()=>go(id)}><Icon name={icon}/><span>{TITLES[id]}</span>{n>0&&<small aria-hidden="true">{n}</small>}</button>;
 const setPage=page||"dav";
 return <main className="signed-in" data-page={manage||settings||pageOpen?"detail":"list"}>
 <div className="rail"><div className="identity"><img className="brand-icon" src="/assets/contacts-icon.svg" alt="" width="38" height="38"/><h1>Contacts</h1></div><nav aria-label="Contacts">
  {nav("all","contacts",count.all)}{nav("favorites","star",count.favorites)}{nav("groups","users",count.groups)}{nav("archive","archive",count.archive)}
  <span className="spacer"/>{nav("trash","trash",count.trash)}
  <button type="button" className="nav" title="Settings" aria-current={settings?"page":undefined} disabled={locked||!!manage} onClick={()=>{Choose(null);SetSettings(true);}}><Icon name="settings"/><span>Settings</span></button></nav></div>
 <nav className="bar" aria-label="Main">{[["all","contacts","People"],["favorites","star","Favorites"],["groups","users","Groups"]].map(([id,icon,name])=><button type="button" key={id} aria-current={!settings&&filter===id?"page":undefined} disabled={locked||!!manage} onClick={()=>go(id)}><Icon name={icon}/>{name}</button>)}<button type="button" aria-current={settings?"page":undefined} disabled={locked||!!manage} onClick={()=>{Choose(null);Page(null);SetSettings(true);}}><Icon name="settings"/>Settings</button></nav>
 {msg&&<p role="alert" className="notice">{msg}</p>}{busy&&<p role="status">Working…</p>}
 {settings?<div className={"settings"+(page?" on-page":"")}><section className="settings-nav" aria-label="Settings"><h2>Settings</h2><ul>{PAGES.map(([id,name,icon])=><li key={id}><button type="button" className="nav" aria-current={setPage===id?"page":undefined} disabled={busy} onClick={()=>Page(id)}><Icon name={icon}/><span>{name}</span></button></li>)}</ul><button type="button" className="nav" disabled={busy} onClick={signOut}><Icon name="log-out"/><span>Sign out</span></button></section>
 <section className="settings-panel" key={setPage} aria-label={PAGES.find(([id])=>id===setPage)[1]}><header className="settings-head"><IconButton icon="arrow-left" label="Back to Settings" className="narrow-only" onClick={()=>Page(null)}/><h2>{PAGES.find(([id])=>id===setPage)[1]}</h2></header>
  {setPage==="dav"&&<><DavSettings link={link} data={data} hidden={hidden} busy={busy} onHide={(href,off)=>Hidden(h=>off?[...h,href]:h.filter(x=>x!==href))} onRefresh={()=>work(refresh)}/><div className="up-to-date"><p className="quiet">{readLabel(read)}</p><Switch label="Keep the list up to date" help="Looks for changes every minute while the list is open. Turns off when you sign out." checked={autoRefresh} disabled={busy} onChange={e=>AutoRefresh(e.target.checked)}/></div></>}
  {setPage==="look"&&<><div className="field-grid"><label>Theme<select value={theme} onChange={e=>Theme(e.target.value)}><option value="auto">Follow system</option><option value="light">Light</option><option value="dark">Dark</option></select></label><label>Sort by<select value={sort} onChange={e=>Sort(e.target.value)}><option value="name">Name A–Z</option><option value="reverse">Name Z–A</option><option value="org">Organization</option></select></label></div>
   <Switch label="Show photos in the list" checked={showPhotos} onChange={e=>ShowPhotos(e.target.checked)}/><Switch label="Show details under names" checked={showDetails} onChange={e=>ShowDetails(e.target.checked)}/><Switch label="Compact list" checked={compact} onChange={e=>Compact(e.target.checked)}/></>}
  {setPage==="same"&&<div className="setting"><div><strong>Possible duplicates</strong><p>People who share a phone number or email address. Nothing is merged by itself.</p></div><button type="button" aria-label="Review possible duplicates" disabled={busy} onClick={()=>{go("all");Mode("duplicates");Q("");}}>Review</button></div>}
  {setPage==="files"&&(file?<>{books.length>1&&<label className="book-choice">Address book<select value={file.href} disabled={busy} onChange={e=>FileBook(e.target.value)}>{books.map(b=><option key={b.href} value={b.href}>{b.name}</option>)}</select></label>}<BackupPanel key={file.href} bookName={file.name} disabled={busy} onExport={downloadEncrypted}/>{open.includes(file)?<RecoveryPanel key={"recovery:"+file.href} bookName={file.name} disabled={busy} onPreview={previewRecovery} onRestore={restoreMissing} onGroup={restoreGroup}/>:<p className="quiet">Nothing can be brought back into {file.name} right now, because it can't be changed.</p>}<div className="setting"><div><strong>Plain export</strong><p>Every contact in one readable file. Keep it somewhere private.</p></div><button type="button" aria-label="Export address book" disabled={busy} onClick={downloadBook}>Export</button></div></>:<p className="nothing">There is no address book yet.</p>)}
  {setPage==="privacy"&&<ul className="plain-text"><li>Your password and these settings are forgotten when you sign out or close the tab.</li><li>Photos are never loaded from other websites.</li><li>A web page can't block screenshots.</li></ul>}
  {setPage==="ai"&&<p className="lead">Contacts has no AI feature yet. Nothing about your contacts is sent to an AI service.</p>}
  {setPage==="help"&&<About/>}</section></div>
 :manage?<ManagePanel cards={manage.cards} groups={groups.filter(usable)} first={manage.first} busy={busy} onCancel={()=>Manage(null)} onApply={applyManage}/>
 :<div className={"workspace"+(color===null?"":" tinted tint-"+color)}><section className={"list-pane directory-panel"+(compact?" compact-directory":"")+(editing?" locked":"")} aria-label={title}>
  <header className="list-head">{parent&&<IconButton icon="arrow-left" label={"Back to "+TITLES[parent]} className="narrow-only" disabled={locked} onClick={()=>go(parent)}/>}<div className="list-title"><h2>{title}</h2><p><span>{subtitle}</span><span aria-hidden="true" className={"read-"+read.phase}>{shortRead(read)}</span><span aria-live="polite" className="sr-only">{readLabel(read)}</span></p></div>
   <Menu icon="more" label="More" disabled={locked}>
    <button type="button" onClick={()=>work(refresh)}><Icon name="refresh-cw"/>Refresh</button>
    <button type="button" className="narrow-only" onClick={()=>go("archive")}><Icon name="archive"/>Archived</button><button type="button" className="narrow-only" onClick={()=>go("trash")}><Icon name="trash"/>Trash</button>
    <button type="button" disabled={!visible.length||filter==="groups"||filter==="trash"} onClick={()=>{Person(null);Choose([]);}}><Icon name="check"/>Choose several</button>
    <button type="button" disabled={!cards.length||!availableActions(visible).length} onClick={()=>{Person(null);Manage({cards:visible.filter(c=>usable(c)&&manageActions.some(([id])=>manageEligible(c,id)))})}}><Icon name="list-checks"/>Manage contacts</button>
    <button type="button" disabled={!open.length} onClick={()=>{go("groups");start(null,true)}}><Icon name="users"/>New group</button><hr/>
    <label className="menu-file"><Icon name="upload"/>Import one contact<input type="file" accept=".vcf,text/vcard,text/x-vcard" disabled={!usual||locked} id="single-file" onChange={selectImport}/></label>
    <label className="menu-file"><Icon name="upload"/>Import several contacts<input type="file" accept=".vcf,text/vcard,text/x-vcard" disabled={!usual||locked} id="bulk-file" onChange={selectBatch}/></label>
    <button type="button" disabled={!file} onClick={downloadBook}><Icon name="download"/>Export address book</button>
   </Menu>
   {filter==="groups"?<button type="button" className="primary round-on-phone" aria-label="New group" disabled={!open.length||locked} onClick={()=>start(null,true)}><Icon name="plus"/><span>New</span></button>:<button type="button" className="primary round-on-phone" aria-label="New contact" disabled={!open.length||locked} onClick={()=>{go("all");start(null)}}><Icon name="plus"/><Icon name="user-plus"/><span>New</span></button>}</header>
  {away&&<div className="silent" role="status"><Icon name="triangle-alert"/><div><strong>GoreeCloud DAV {data.away?"is not answering":"couldn't be read"}</strong><p>{read.lastSuccess?"You see it as it was at "+new Date(read.lastSuccess).toLocaleTimeString([],{hour:"numeric",minute:"2-digit"})+".":"Nothing was read from it yet."}</p></div><IconButton icon="refresh-cw" label="Try DAV again" disabled={busy||locked} onClick={()=>work(refresh)}/></div>}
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
  <div className="list-scroll" onKeyDown={move}>
   {mode==="duplicates"&&filter!=="groups"&&<p className="quiet">Shared phone numbers or emails are possible matches, not proof of duplicates. Review individually; no automatic merge.</p>}
   {!visible.length&&<p className="nothing">{read.phase==="reading"?"Loading your contacts…":read.phase==="failed"&&!cards.length?"Address book not loaded. Refresh to retry.":"No matching entries."}</p>}
   {sections(visible,sort).map(({label,items})=><section key={label+items[0].index} aria-label={label||undefined}>{label&&<h3>{label}</h3>}<ul>{items.map(({card:c,index})=>{const on=chosen?.includes(c.href);return <li key={c.href}><button type="button" id={"directory-row-"+index} className={"entry"+(on?" picked":"")} aria-current={!chosen&&c.href===selected?.href?"true":undefined} aria-pressed={chosen?!!on:undefined} disabled={locked} onClick={()=>chosen?Choose(on?chosen.filter(x=>x!==c.href):[...chosen,c.href].slice(0,MANAGE_LIMIT)):openPerson(c)}>{on?<span className="avatar tick" aria-hidden="true"><Icon name="check"/></span>:<Avatar card={c} show={showPhotos}/>}<span><strong>{c.name}</strong>{(c.group||showDetails)&&<small>{primaryLine(c)}</small>}</span>{c.favorite&&!c.group&&<><Icon name="star" solid/><span className="sr-only">Favorite</span></>}</button></li>})}</ul></section>)}
  </div>{jumps.length>2&&<LetterStrip jumps={jumps} onJump={jump}/>}</section>
 {jumps.length>0?<LetterTabs key={fresh} jumps={tabLetters} current={letter} onJump={jump}/>:<div className="tabs"/>}
 <div className={"pane"+(fresh&&selected?.uid===fresh?" fresh":"")}>{!editing&&(selected?<PersonView key={selected.href} card={selected} cards={cards} groups={groups} busy={busy} frozen={frozen} showPhotos={showPhotos} share={share} heading={heading} onBack={back} onEdit={()=>start(selected,selected.group)} onFavorite={()=>put(selected,{favorite:!selected.favorite})} onArchive={()=>put(selected,{archived:!selected.archived})} onTrash={()=>trash(selected)} onOpen={openPerson} onGroup={g=>go("g:"+g.href)} shareProps={shareFor(selected)}
    note={!frozen?null:away?"GoreeCloud DAV is not answering. You can change this again when it does.":"This address book is read only for you."}/>
  :<div className="empty"><Icon name="contacts"/><p>{count.all?"Choose someone to see their details.":read.phase==="ready"?"Add your first contact with the button above the list.":""}</p></div>)}
 {batch&&<BatchPreview batch={batch} bookName={batch.into.name} busy={busy} heading={heading} onConfirm={confirmBatch} onCancel={()=>SetBatch(null)} books={open} into={batch.into.href} onInto={href=>work(()=>planned(batch.items,open.find(b=>b.href===href)))}/>}
 {incoming&&<ImportPreview card={incoming.card} bookName={incoming.into.name} busy={busy} heading={heading} onConfirm={confirmImport} onCancel={()=>I(null)} books={open} into={incoming.into.href} onInto={href=>I(v=>({...v,into:open.find(b=>b.href===href)}))}/>}
 {draft&&(edit?.trashed&&!edit.group?<TrashedContact card={edit} busy={busy||!usable(edit)} heading={heading} onRestore={restoreTrashed} onCancel={leave} onDelete={deleteTrashed}/>
  :<Editor draft={draft} edit={edit} contacts={contacts.filter(c=>bookOf(c)===(edit?bookOf(edit):where)).sort(byName)} cards={cards.filter(usable)} books={open} busy={busy} conflict={conflict} share={share} shareProps={shareFor(edit)} heading={heading} change={change} onSubmit={saveDraft} onCancel={leave} onCheck={checkServer} onLoadLatest={()=>{start(conflict.latest);M("Server version loaded. Review and edit again.")}} onPhoto={e=>{const picture=e.target.files?.[0];e.target.value="";if(picture)work(async()=>change("photoEdit",await selectPhoto(picture)))}} onTransfer={transfer} onRemove={removeEdited}
    where={{missing:!edit&&!where,choice:!edit&&<SaveIn value={where} books={open} busy={busy} onChange={href=>{Where(href);if(draft.group)change("members",[]);}}/>}}/>)}</div></div>}
 {question&&<Question key={question.title} {...question} onAnswer={answer}/>}</main>;
}
createRoot(document.getElementById("root")).render(<App/>);
