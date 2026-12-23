import {transferPlan,verifyTransfer,verifyDestination} from "./transfer.js";
import {manageActions,manageEligible,availableActions,managePlan,executeManage,manageSummary} from "./bulk-manage.js";
import {groupPlan} from "./group-membership.js";
import {initialRead,startRead,finishRead,failRead,readLabel,shortRead,autoDue} from "./read-status.js";
import React,{useState as S,useEffect,useRef} from "react";
import {createRoot} from "react-dom/client";
import {Dav,RevisionConflict,typedOrigin,knownServer,byName} from "./dav.js";
import {makeCard,values,primaryLine} from "./cards.js";
import {exportBook,encryptedBook} from "./export.js";
import {unlockBackup,MAX_FILE,withinRecoveryLimits} from "./backup-recovery.js";
import {previewGroups} from "./group-recovery.js";
import {directory,duplicatePaths,sections,sectionStarts} from "./directory.js";
import {readCard,IMPORT_LIMIT} from "./import.js";
import {readBatch,BULK_LIMIT,planBatch,batchSummary} from "./bulk.js";
import {shareCard,shareDefaults} from "./share.js";
import {selectPhoto} from "./photo.js";
import {Avatar,Icon,IconButton,Menu,Question} from "./ui.jsx";
import {PersonView} from "./person.jsx";
import {Editor,Switch} from "./editor.jsx";
import {About,BackupPanel,BatchPreview,ImportPreview,ManagePanel,RecoveryPanel,TrashedContact} from "./panels.jsx";
import "./style.css";
function App(){
 const [client,C]=S(null),[books,B]=S([]),[book,K]=S(""),[cards,A]=S([]),[search,Q]=S(""),[filter,F]=S("all"),[edit,E]=S(null),[draft,D]=S(null),[msg,M]=S(""),[busy,U]=S(false),[newBook,N]=S("");
 const [read,SetRead]=S(initialRead),[autoRefresh,AutoRefresh]=S(false),[manage,Manage]=S(null);
 const inFlight=useRef(false);
 // One question at a time. The answer to an earlier one that is still open is no.
 const [question,SetQuestion]=S(null),passBack=useRef(false);
 const ask=q=>new Promise(done=>{question?.done(false);SetQuestion({...q,done});});
 function answer(ok){SetQuestion(null);question?.done(ok);}
 // undefined while asking, null when the web app's server does not say: then the person types it.
 const [server,Server]=S(undefined);
 useEffect(()=>{knownServer().then(Server);},[]);
 const [conflict,Conflict]=S(null);
 const [person,Person]=S(null),heading=useRef(null),opened=useRef(null),baseline=useRef("");
 const [settings,SetSettings]=S(false),[theme,Theme]=S("auto"),[showPhotos,ShowPhotos]=S(true),[showDetails,ShowDetails]=S(true),[compact,Compact]=S(false);
 useEffect(()=>{document.documentElement.dataset.gcTheme=theme;return()=>{delete document.documentElement.dataset.gcTheme}},[theme]);
 const [mode,Mode]=S("any"),[sort,Sort]=S("name"),[incoming,I]=S(null),[batch,SetBatch]=S(null),[share,SetShare]=S(null);
 async function work(fn){if(inFlight.current)return;inFlight.current=true;U(true);M("");try{await fn()}catch(e){M(e.message||"Request failed. Refresh before retrying.")}finally{inFlight.current=false;U(false)}}
 async function load(c,b,keep=false){if(!keep||book!==b)A([]);K(b);SetRead(r=>startRead(r,b));if(b)try{A(await c.list(b));const now=Date.now();SetRead(r=>finishRead(r,now));}catch(e){A([]);SetRead(failRead);throw e;}}
 useEffect(()=>{
   if(!autoRefresh||!client||!book||busy||question||settings||draft||incoming||batch||manage||search||read.phase!=="ready")return;
   const tick=()=>{
     if(document.visibilityState!=="visible"||!document.hasFocus()||document.activeElement?.matches("input,textarea,select,[contenteditable=true]")||inFlight.current||!autoDue(read,Date.now()))return;
     work(()=>load(client,book,true));
   };
   const timer=setInterval(tick,5000);
   return()=>clearInterval(timer);
 },[autoRefresh,client,book,busy,!!question,settings,draft,incoming,batch,manage,search,read]);
 async function login(e){e.preventDefault();let form=e.currentTarget;let data=new FormData(form);await work(async()=>{const c=new Dav(server||typedOrigin(data.get("server")),data.get("username"),data.get("password"));form.elements.password.value="";let b=await c.books();B(b);C(c);await load(c,b[0]?.href||"")});}
 async function downloadBook(){if(!await ask({title:"Export "+(bookName||"this address book")+"?",text:"The file holds everyone in it, with groups, archived people, Trash and private notes. Anyone who gets the file can read it.",yes:"Export"}))return;await work(async()=>{const fresh=await client.list(book);const payload=exportBook(fresh);const url=URL.createObjectURL(new Blob([payload],{type:"text/vcard;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="GoreeCloud-Contacts.vcf";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);M("Export prepared. Keep the downloaded file private.");});}
 async function downloadEncrypted(password){await work(async()=>{const fresh=await client.list(book);const payload=await encryptedBook(fresh,password);try{const url=URL.createObjectURL(new Blob([payload],{type:"application/octet-stream"}));const a=document.createElement("a");a.href=url;a.download="GoreeCloud-Contacts.gccbackup";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);M("Encrypted backup prepared. Keep your passphrase separately.");}finally{payload.fill(0);}});}
 async function previewRecovery(file,password,show){await work(async()=>{if(file.size<49||file.size>MAX_FILE)throw Error("Unsupported backup size.");const bytes=new Uint8Array(await file.arrayBuffer());let data;try{data=await unlockBackup(bytes,password);}finally{bytes.fill(0);}const fresh=await client.list(book);show({data,plan:planBatch(data.contacts,fresh),groupPlans:previewGroups(data.groupCards,fresh)});});}
 async function restoreMissing(ready){await work(async()=>{if(!withinRecoveryLimits(ready))throw Error("Unsupported recovery size.");const result=await client.importBatch(book,ready);const summary=batchSummary(result);F("all");Mode("any");Q("");try{await load(client,book);M(summary);}catch{M(summary+" The list couldn't be updated. Refresh to see the result.");}});}
 async function restoreGroup(plan){await work(async()=>{await client.restoreGroup(book,plan);F("groups");Mode("any");Q("");try{await load(client,book);M("Group restored and verified.");}catch{M("Group restored and verified. Refresh to see it.");}});}
 function start(old,group=false){Conflict(null);SetShare(null);E(old||null);const next=old?{...old}:{name:"",email:[],phone:[],org:"",note:"",nickname:"",title:"",websites:[],birthday:"",anniversary:"",favorite:false,archived:false,addresses:[],relationships:[],group,members:[]};baseline.current=JSON.stringify(next);D(next);}
 function change(k,v){D(d=>({...d,[k]:v}));}
 const contacts=cards.filter(x=>!x.group),groups=cards.filter(x=>x.group);
 // The open person is found again after every read, by path or, for a contact just created here, by its identifier.
 const selected=person&&cards.find(c=>!c.trashed&&(c.href===person||c.uid===person))||null;
 const locked=busy||!!draft||!!incoming||!!batch,editing=!!(draft||incoming||batch),pageOpen=editing||!!selected;
 const bookName=books.find(b=>b.href===book)?.name;
 const count={all:contacts.filter(c=>!c.archived&&!c.trashed).length,favorites:contacts.filter(c=>c.favorite&&!c.archived&&!c.trashed).length,archive:contacts.filter(c=>c.archived&&!c.trashed).length,trash:contacts.filter(c=>c.trashed).length,groups:groups.length};
 const places={all:"Everyone",favorites:"Favorites",archive:"Archived",trash:"Trash",groups:"Groups"};
 const title=places[filter]||groups.find(g=>"g:"+g.href===filter)?.name||"Everyone";
 // Places that the bar on a phone does not list have their own way back.
 const parent=filter==="archive"||filter==="trash"?"all":filter.startsWith("g:")?"groups":null;
 function go(id){SetSettings(false);F(id);Mode("any");Person(null);SetShare(null);}
 function open(card){if(card.trashed&&!card.group){Person(null);start(card);return;}SetShare(null);Person(card.href);}
 function back(){const row=visible.findIndex(c=>c===selected);Person(null);SetShare(null);opened.current=row;}
 function move(e){if(e.key!=="ArrowDown"&&e.key!=="ArrowUp")return;const rows=[...e.currentTarget.querySelectorAll(".entry:not(:disabled)")],at=rows.indexOf(document.activeElement);const next=rows[at+(e.key==="ArrowDown"?1:-1)];if(at>=0&&next){e.preventDefault();next.focus();}}
 async function put(card,changes){await work(async()=>{await client.save(book,makeCard({...card,...changes},card),card);await load(client,book,true);});}
 const toTrash=card=>ask({title:"Move "+card.name+" to Trash?",text:"You can bring them back from Trash. Other contacts apps may still show them.",yes:"Move to Trash"});
 async function trash(card){if(await toTrash(card))put(card,{trashed:true});}
 const dirty=!!draft&&JSON.stringify(draft)!==baseline.current;
 const discard=()=>ask({title:"Discard your changes?",text:"What you changed here is not saved yet.",yes:"Discard",no:"Keep editing",danger:true});
 async function leave(){if(dirty&&!await discard())return false;opened.current="edited";D(null);E(null);Conflict(null);SetShare(null);return true;}
 async function saveDraft(){await work(async()=>{if(conflict)return;const saved=makeCard(draft,edit);try{await client.save(book,saved,edit);}catch(e){if(!(e instanceof RevisionConflict)||!edit)throw e;Conflict({checked:false,latest:null});return;}if(!draft.group&&draft.archived!==!!edit?.archived){F(draft.archived?"archive":"all");Mode("any");Q("");}opened.current="edited";Person(edit?.href||values(saved,"UID")[0]);D(null);E(null);SetShare(null);await load(client,book,true)});}
 async function checkServer(){await work(async()=>{const fresh=await client.list(book);const matches=fresh.filter(c=>c.href===edit.href&&c.uid===edit.uid&&c.group===edit.group&&!c.trashed&&c.etag);Conflict({checked:true,latest:matches.length===1?matches[0]:null});});}
 async function transfer(source,target,destination){await work(async()=>{const latest=await client.list(book),a=verifyTransfer(source,latest),b=target?verifyTransfer(target,latest):null;const plan=transferPlan(a,b);const confirmedBook=b?book:verifyDestination(destination,await client.books());await client.save(confirmedBook,makeCard(plan.data,b),b);D(null);E(null);SetShare(null);F("all");Mode("any");Q("");await load(client,book);M(b?"Contact methods combined. Source retained.":confirmedBook===book?"Contact copy created.":"Contact copy created in destination address book.")});}
 async function removeEdited(){if(!await(edit.group?ask({title:"Delete the group "+edit.name+"?",text:"The people in it stay. You can't undo this.",yes:"Delete group",danger:true}):toTrash(edit)))return;work(async()=>{if(edit.group)await client.remove(book,edit);else await client.save(book,makeCard({...edit,trashed:true},edit),edit);D(null);E(null);SetShare(null);await load(client,book)});}
 function restoreTrashed(){work(async()=>{await client.save(book,makeCard({...edit,trashed:false},edit),edit);D(null);E(null);F(edit.archived?"archive":"all");Mode("any");Q("");await load(client,book)});}
 async function deleteTrashed(){if(await ask({title:"Delete "+edit.name+" for good?",text:"You can't undo this.",yes:"Delete",danger:true}))work(async()=>{await client.remove(book,edit);D(null);E(null);await load(client,book)});}
 const shareFor=card=>({onStart:()=>SetShare({...shareDefaults}),onChange:SetShare,onSave:()=>saveShare(card),onCancel:()=>SetShare(null)});
 // Closing the page or going back must not lose an unsaved draft without asking.
 useEffect(()=>{if(!dirty)return;const ask=e=>e.preventDefault();window.addEventListener("beforeunload",ask);return()=>window.removeEventListener("beforeunload",ask);},[dirty]);
 // The browser's Back button closes what is open before it leaves the app. The history entry holds no contact data.
 const phone=()=>window.matchMedia("(max-width: 719px)").matches,layers=client?[question,draft,incoming,batch,manage,settings,selected&&phone(),parent&&phone()].filter(Boolean).length:0,layer=layers>0;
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
   if(incoming)I(null);else if(batch)SetBatch(null);else if(manage)Manage(null);else if(settings)SetSettings(false);
   else if(selected)back();else go(parent);
  };
  window.addEventListener("popstate",close);return()=>window.removeEventListener("popstate",close);
 });
 async function signOut(){if(dirty&&!await discard())return;SetSettings(false);C(null);A([]);B([]);K("");SetRead(initialRead());AutoRefresh(false);Manage(null);Conflict(null);D(null);E(null);SetShare(null);M("");Q("");F("all");Mode("any");Sort("name");I(null);SetBatch(null);Person(null);Theme("auto");ShowPhotos(true);ShowDetails(true);Compact(false);}
 // On a phone the list and the person are separate pages, so keyboard and screen-reader focus follows the page.
 useEffect(()=>{
  const from=opened.current;opened.current=null;
  if(draft&&!edit?.trashed||incoming||batch)heading.current?.focus({preventScroll:true});
  else if(typeof from==="number")document.getElementById("directory-row-"+from)?.focus();
  else if(selected&&!draft&&(from==="edited"||window.matchMedia("(max-width: 719px)").matches))heading.current?.focus();
 },[selected?.href,!!draft,!!incoming,!!batch]);
 const visible=directory(cards,{query:search,scope:filter,mode,sort});
 const duplicateCount=duplicatePaths(cards).size;
 const jumps=sectionStarts(visible,sort);
 async function selectImport(e){const file=e.target.files?.[0];e.target.value="";if(!file)return;await work(async()=>{if(file.size>IMPORT_LIMIT)throw Error("Unsupported vCard size (512 KiB maximum).");const card=readCard(new Uint8Array(await file.arrayBuffer()));I({card,book});});}
 async function selectBatch(e){const file=e.target.files?.[0];e.target.value="";if(!file)return;await work(async()=>{if(file.size>BULK_LIMIT)throw Error("Unsupported import size (4 MiB maximum).");const items=readBatch(new Uint8Array(await file.arrayBuffer()));const fresh=await client.list(book);SetBatch({items,book,plan:planBatch(items,fresh)});});}
 async function confirmBatch(){await work(async()=>{if(!batch||batch.book!==book)throw Error("Address book changed. Select the file again.");const items=batch.items;SetBatch(null);const result=await client.importBatch(book,items);const summary=batchSummary(result);F("all");Mode("any");Q("");try{await load(client,book);M(summary);}catch{M(summary+" The list couldn't be updated. Refresh to see the result.");}});}
 function saveShare(card){if(!share||!card||card.group)return;work(async()=>{const payload=shareCard(card,share);const url=URL.createObjectURL(new Blob([payload],{type:"text/vcard;charset=utf-8"}));const a=document.createElement("a");a.href=url;a.download="GoreeCloud-Contact.vcf";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);SetShare(null);M("Selected contact fields exported. Keep the file private.");});}
 async function confirmImport(){await work(async()=>{if(!incoming||incoming.book!==book)throw Error("Address book changed. Select the file again.");await client.importCard(book,incoming.card);I(null);F("all");Mode("any");Q("");await load(client,book);M("Contact imported.");});}

 return <main className={client?"signed-in":"signed-out"} data-page={client&&!settings&&(manage||pageOpen)?"detail":"list"}>{!client?<header className="welcome"><div className="welcome-faces" aria-hidden="true"><span className="avatar tint-1"><Icon name="phone"/></span><span className="avatar tint-3"><Icon name="cake"/></span><span className="avatar tint-5"><Icon name="heart"/></span></div><img className="brand-icon" src="/assets/contacts-icon.svg" alt="" width="72" height="72"/><h1>Contacts</h1><p>Private address books</p></header>:<>
 <div className="rail"><div className="identity"><img className="brand-icon" src="/assets/contacts-icon.svg" alt="" width="36" height="36"/><h1>Contacts</h1></div><nav aria-label="Contacts">
  {[["all","contacts"],["favorites","star"],["archive","archive"]].map(([id,icon])=><button type="button" className="nav" title={places[id]} aria-current={!settings&&filter===id?"page":undefined} disabled={locked||!!manage} key={id} onClick={()=>go(id)}><Icon name={icon}/><span>{places[id]}</span>{count[id]>0&&<small aria-hidden="true">{count[id]}</small>}</button>)}
  <div className="nav-groups"><div className="nav-title"><button type="button" className="nav" title="Groups" aria-current={!settings&&filter==="groups"?"page":undefined} disabled={locked||!!manage} onClick={()=>go("groups")}><Icon name="users"/><span>Groups</span></button><IconButton icon="plus" label="New group" disabled={!book||locked||!!manage} onClick={()=>{go("groups");start(null,true)}}/></div>
  {groups.map(g=><button type="button" className="nav nav-group" title={g.name} aria-current={!settings&&filter==="g:"+g.href?"page":undefined} disabled={locked||!!manage} key={g.href} onClick={()=>go("g:"+g.href)}><Avatar card={g}/><span>{g.name}</span></button>)}</div>
  <button type="button" className="nav nav-end" title="Trash" aria-current={!settings&&filter==="trash"?"page":undefined} disabled={locked||!!manage} onClick={()=>go("trash")}><Icon name="trash"/><span>Trash</span>{count.trash>0&&<small aria-hidden="true">{count.trash}</small>}</button>
  <button type="button" className="nav" title="Settings" aria-current={settings?"page":undefined} disabled={locked||!!manage} onClick={()=>SetSettings(true)}><Icon name="settings"/><span>Settings</span></button>
  <button type="button" className="nav" title="Sign out" disabled={busy} onClick={signOut}><Icon name="log-out"/><span>Sign out</span></button></nav></div>
 <nav className="bar" aria-label="Main">{[["all","contacts","People"],["favorites","star","Favorites"],["groups","users","Groups"]].map(([id,icon,name])=><button type="button" key={id} aria-current={!settings&&filter===id?"page":undefined} disabled={locked||!!manage} onClick={()=>go(id)}><Icon name={icon}/>{name}</button>)}<button type="button" aria-current={settings?"page":undefined} disabled={locked||!!manage} onClick={()=>SetSettings(true)}><Icon name="settings"/>Settings</button></nav></>}
 {msg&&<p role="alert" className="notice">{msg}</p>}{busy&&<p role="status">Working…</p>}
 {!client?<form className="panel login" onSubmit={login}><div className="eyebrow">PRIVATE DIRECTORY</div><h2>Connect to your address books</h2><p>Your password stays in this browser tab. This web app only passes it on to {server?<strong>{server.slice(8)}</strong>:"the server you name here"}.</p>{server===null&&<label>Server<input name="server" type="text" inputMode="url" autoComplete="url" autoCapitalize="none" spellCheck={false} maxLength={300} placeholder="carddav.example" required/></label>}<label>Username<input name="username" autoComplete="username" required/></label><label>Password<input name="password" type="password" autoComplete="current-password" required/></label><button className="primary" disabled={busy||server===undefined}>Connect</button></form>:settings?<section className="panel settings-panel" aria-label="Settings"><div className="eyebrow">GOREECLOUD CONTACTS</div><h2>Settings</h2>
 <fieldset><legend>Account and address books</legend><p>Server: {client.origin.slice(8)}</p><p>Address book: {books.find(b=>b.href===book)?.name||"None selected"}</p><p>{readLabel(read)}</p><Switch label="Keep the list up to date" help="Looks for changes every minute while the list is open. Turns off when you sign out." checked={autoRefresh} disabled={busy} onChange={e=>AutoRefresh(e.target.checked)}/><button disabled={busy} onClick={()=>work(async()=>{const fresh=await client.books();B(fresh);F("all");Mode("any");Q("");await load(client,fresh.find(b=>b.href===book)?.href||fresh[0]?.href||"")})}>Refresh address books</button></fieldset>
 <fieldset><legend>Appearance</legend><label>Theme<select value={theme} onChange={e=>Theme(e.target.value)}><option value="auto">Follow system</option><option value="light">Light</option><option value="dark">Dark</option></select></label><label>Sort by<select value={sort} onChange={e=>Sort(e.target.value)}><option value="name">Name A–Z</option><option value="reverse">Name Z–A</option><option value="org">Organization</option></select></label>
 <label className="check"><input type="checkbox" checked={showPhotos} onChange={e=>ShowPhotos(e.target.checked)}/>Show photos in the list</label><label className="check"><input type="checkbox" checked={showDetails} onChange={e=>ShowDetails(e.target.checked)}/>Show details under names</label><label className="check"><input type="checkbox" checked={compact} onChange={e=>Compact(e.target.checked)}/>Compact list</label>
 <div className="setting"><div><strong>Possible duplicates</strong><p>People who share a phone number or email address.</p></div><button type="button" aria-label="Review possible duplicates" disabled={!book||busy} onClick={()=>{F("all");Mode("duplicates");Q("");Person(null);SetSettings(false)}}>Review</button></div></fieldset>
 <fieldset><legend>Data and privacy</legend><BackupPanel key={book} bookName={bookName||"Selected book"} disabled={!book||busy} onExport={downloadEncrypted}/><RecoveryPanel key={"recovery:"+book} bookName={bookName||"Selected book"} disabled={!book||busy} onPreview={previewRecovery} onRestore={restoreMissing} onGroup={restoreGroup}/><div className="setting"><div><strong>Plain export</strong><p>Every contact in one readable file. Keep it somewhere private.</p></div><button type="button" aria-label="Export address book" disabled={!book||busy} onClick={downloadBook}>Export</button></div><p className="quiet">Your password and these settings are forgotten when you sign out or close the tab. Photos are never loaded from other websites. A web page can't block screenshots.</p></fieldset>
 <About/><div className="last"><button type="button" className="primary" disabled={busy} onClick={()=>SetSettings(false)}>Done</button><button type="button" className="narrow-only" disabled={busy} onClick={signOut}>Sign out</button></div></section>:manage?<ManagePanel cards={manage} groups={groups} busy={busy} onCancel={()=>Manage(null)} onApply={(selected,action,target)=>work(async()=>{
   Manage(null);const fresh=await client.list(book);const plan=action.startsWith("group-")?[groupPlan(selected,target,fresh,action)]:managePlan(selected,fresh,action);
   const result=await executeManage(plan,change=>client.save(book,makeCard(change.next,change.old),change.old));
   const summary=manageSummary(result);try{await load(client,book);M(summary);}catch{M(summary+" The list couldn't be updated. Refresh to see the result.")}
 })}/>:<div className="workspace"><section className={"list-pane directory-panel"+(compact?" compact-directory":"")+(editing?" locked":"")} aria-label={title}>
  <header className="list-head">{parent&&<IconButton icon="arrow-left" label={"Back to "+places[parent]} className="narrow-only" disabled={locked} onClick={()=>go(parent)}/>}<div className="list-title"><h2>{title}</h2><div className="book-line"><label><span className="sr-only">Address book</span><select value={book} disabled={locked} onChange={e=>work(async()=>{go("all");await load(client,e.target.value)})}>{!book&&<option value="">No address book</option>}{books.map(b=><option key={b.href} value={b.href}>{b.name}</option>)}</select></label><span aria-hidden="true" className={"read-"+read.phase}>{shortRead(read)}</span><span aria-live="polite" className="sr-only">{readLabel(read)}</span></div></div>
   <Menu icon="more" label="More" disabled={locked}>
    <button type="button" disabled={!book} onClick={()=>work(()=>load(client,book,true))}><Icon name="refresh-cw"/>Refresh</button>
    <button type="button" className="narrow-only" onClick={()=>go("archive")}><Icon name="archive"/>Archived</button><button type="button" className="narrow-only" onClick={()=>go("trash")}><Icon name="trash"/>Trash</button>
    <button type="button" disabled={read.phase!=="ready"||!availableActions(visible).length} onClick={()=>{Person(null);Manage(visible.filter(c=>manageActions.some(([id])=>manageEligible(c,id))))}}><Icon name="list-checks"/>Manage contacts</button>
    <button type="button" disabled={!book} onClick={()=>{go("groups");start(null,true)}}><Icon name="users"/>New group</button><hr/>
    <label className="menu-file"><Icon name="upload"/>Import one contact<input type="file" accept=".vcf,text/vcard,text/x-vcard" disabled={!book||locked} id="single-file" onChange={selectImport}/></label>
    <label className="menu-file"><Icon name="upload"/>Import several contacts<input type="file" accept=".vcf,text/vcard,text/x-vcard" disabled={!book||locked} id="bulk-file" onChange={selectBatch}/></label>
    <button type="button" disabled={!book} onClick={downloadBook}><Icon name="download"/>Export address book</button><hr/>
    <form onSubmit={e=>{e.preventDefault();work(async()=>{const b=await client.createBook(newBook);B(await client.books());N("");go("all");await load(client,b)})}}><label>New address book<input value={newBook} onChange={e=>N(e.target.value)} required maxLength={120}/></label><button>Create address book</button></form>
   </Menu>
   {filter==="groups"?<IconButton icon="plus" label="New group" className="primary" disabled={!book||locked} onClick={()=>start(null,true)}/>:<IconButton icon="user-plus" label="New contact" className="primary" disabled={!book||locked} onClick={()=>{go("all");start(null)}}/>}</header>
  <div className="search-row"><label className="search"><Icon name="search"/><span className="sr-only">Search contacts</span><input type="search" value={search} onChange={e=>Q(e.target.value)} placeholder="Search"/></label>
   <Menu icon="sliders-horizontal" label="Sort and filter" disabled={locked}>
    <label>Sort<select value={sort} onChange={e=>Sort(e.target.value)}><option value="name">Name A–Z</option><option value="reverse">Name Z–A</option><option value="org">Organization</option></select></label>
    <label>Show<select value={mode} disabled={filter==="groups"||filter==="trash"} onChange={e=>Mode(e.target.value)}><option value="any">All entries</option><option value="phone">With phone</option><option value="email">With email</option><option value="duplicates">Possible duplicates ({duplicateCount})</option></select></label>
    {jumps.length>1&&<label>Jump to section<select value="" onChange={e=>{const index=Number(e.target.value);if(e.target.value!==""&&Number.isInteger(index)&&index>=0&&index<visible.length){const row=document.getElementById("directory-row-"+index);row?.focus({preventScroll:true});row?.scrollIntoView({block:"nearest"});}}}><option value="">Choose a letter</option>{jumps.map(([letter,index])=><option key={letter} value={index}>{letter}</option>)}</select></label>}
   </Menu></div>
  {mode!=="any"&&<button type="button" className="chip" disabled={locked} onClick={()=>Mode("any")}>{({phone:"With phone",email:"With email",duplicates:"Possible duplicates"})[mode]}<Icon name="close"/><span className="sr-only">Show all entries</span></button>}
  <div className="list-scroll" onKeyDown={move}>
   {mode==="duplicates"&&filter!=="groups"&&<p className="quiet">Shared phone numbers or emails are possible matches, not proof of duplicates. Review individually; no automatic merge.</p>}
   {!visible.length&&<p className="nothing">{read.phase==="ready"?"No matching entries.":read.phase==="failed"?"Address book not loaded. Refresh to retry.":read.phase==="reading"?"Loading address book…":"Select an address book."}</p>}
   {sections(visible,sort).map(({label,items})=><section key={label+items[0].index} aria-label={label||undefined}>{label&&<h3>{label}</h3>}<ul>{items.map(({card:c,index})=><li key={c.href}><button type="button" id={"directory-row-"+index} className="entry" aria-current={c===selected?"true":undefined} disabled={locked} onClick={()=>open(c)}><Avatar card={c} show={showPhotos}/><span><strong>{c.name}</strong>{(c.group||showDetails)&&<small>{primaryLine(c)}</small>}</span>{c.favorite&&!c.group&&<><Icon name="star" solid/><span className="sr-only">Favorite</span></>}</button></li>)}</ul></section>)}
  </div></section>
 <div className="pane">{!editing&&(selected?<PersonView key={selected.href} card={selected} cards={cards} groups={groups} busy={busy} showPhotos={showPhotos} share={share} heading={heading} onBack={back} onEdit={()=>start(selected,selected.group)} onFavorite={()=>put(selected,{favorite:!selected.favorite})} onArchive={()=>put(selected,{archived:!selected.archived})} onTrash={()=>trash(selected)} onOpen={open} onGroup={g=>go("g:"+g.href)} shareProps={shareFor(selected)}/>:<div className="empty"><Icon name="contacts"/><p>{count.all?"Choose someone to see their details.":read.phase==="ready"?"Add your first contact with the button above the list.":""}</p></div>)}
 {batch&&<BatchPreview batch={batch} bookName={books.find(b=>b.href===batch.book)?.name||batch.book} busy={busy} heading={heading} onConfirm={confirmBatch} onCancel={()=>SetBatch(null)}/>}
 {incoming&&<ImportPreview card={incoming.card} bookName={bookName||book} busy={busy} heading={heading} onConfirm={confirmImport} onCancel={()=>I(null)}/>}
 {draft&&(edit?.trashed&&!edit.group?<TrashedContact card={edit} busy={busy} heading={heading} onRestore={restoreTrashed} onCancel={leave} onDelete={deleteTrashed}/>
  :<Editor draft={draft} edit={edit} contacts={[...contacts].sort(byName)} cards={cards} books={books} book={book} busy={busy} conflict={conflict} share={share} shareProps={shareFor(edit)} heading={heading} change={change} onSubmit={saveDraft} onCancel={leave} onCheck={checkServer} onLoadLatest={()=>{start(conflict.latest);M("Server version loaded. Review and edit again.")}} onPhoto={e=>{const file=e.target.files?.[0];e.target.value="";if(file)work(async()=>change("photoEdit",await selectPhoto(file)))}} onTransfer={transfer} onRemove={removeEdited}/>)}</div></div>}{question&&<Question key={question.title} {...question} onAnswer={answer}/>}</main>
}
createRoot(document.getElementById("root")).render(<App/>);
