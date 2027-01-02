// Screens around the directory: import previews, Trash, managing several contacts, backup and recovery, and About.
import React,{useState as S} from "react";
import {byName} from "./dav.js";
import {Avatar,Icon} from "./ui.jsx";
import {TaskBar} from "./editor.jsx";
import {facts,headline} from "./person.js";
import {eligible} from "./transfer.js";
import {MANAGE_LIMIT,manageEligible,availableActions} from "./bulk-manage.js";
import {eligibleGroup,groupActions} from "./group-membership.js";
import {withinRecoveryLimits} from "./backup-recovery.js";
import {bookOf} from "./book.js";
import {Strip} from "./strip.jsx";

// Everything in the card, as plain text. A preview or a card in Trash offers no links.
function Contents({card,note}){
 const rows=facts(card);
 return <><header className="person-head"><Avatar card={card} large/><div><h3>{card.name}</h3>{headline(card)&&<p>{headline(card)}</p>}{note&&<p className="tag"><Icon name={note[0]}/>{note[1]}</p>}</div></header>
  {rows.length>0?<ul className="facts">{rows.map((r,i)=><li key={i}><Icon name={r.icon}/><div><strong>{r.shown}</strong><small>{r.label}</small></div></li>)}</ul>:<p className="nothing">No phone number, email or other details.</p>}
  {card.note?.trim()&&<section className="note"><h3>Note</h3><p>{card.note.trim()}</p></section>}</>;
}
const Into=({books,into,busy,onInto})=>books.length<2?null:<label className="book-choice">Address book<select value={into} disabled={busy} onChange={e=>onInto(e.target.value)}>{books.map(b=><option key={b.href} value={b.href}>{b.name}</option>)}</select></label>;
export function ImportPreview({card,bookName,busy,heading,onConfirm,onCancel,...into}){
 return <section className="panel editor" aria-label="Import preview"><TaskBar title="Import contact?" heading={heading}><button type="button" aria-label="Cancel import" disabled={busy} onClick={onCancel}>Cancel</button><button type="button" className="primary" aria-label="Import contact" disabled={busy} onClick={onConfirm}>Import</button></TaskBar>
  <p className="lead">Into <strong>{bookName}</strong>. Every field in the file is added, including private notes and details not shown here. Nothing already in the book is changed. If this contact is already there, the import is refused.</p><Into busy={busy} {...into}/><Contents card={card}/></section>;
}
export function BatchPreview({batch,bookName,busy,heading,onConfirm,onCancel,...into}){
 const skipped=new Set(batch.plan.skipped.map(c=>c.uid)),fresh=batch.plan.ready.length;
 return <section className="panel editor" aria-label="Bulk import preview"><TaskBar title="Import contacts?" heading={heading}><button type="button" aria-label="Cancel bulk import" disabled={busy} onClick={onCancel}>Cancel</button><button type="button" className="primary" aria-label={"Import "+fresh+" new"} disabled={busy||!fresh} onClick={onConfirm}>Import {fresh}</button></TaskBar>
  <p className="lead">Into <strong>{bookName}</strong>. {batch.items.length} in the file · {fresh} new · {skipped.size} already in this book.</p>
  <p className="quiet">Every field in the file is added, including private ones. Nothing already in the book is changed. If one fails, the rest stop, and you see what was added.</p><Into busy={busy} {...into}/>
  <ul className="people">{batch.items.map(c=><li key={c.uid}><Avatar card={c}/><strong>{c.name}</strong><span className={"badge"+(skipped.has(c.uid)?"":" on")}>{skipped.has(c.uid)?"Already here":"Add"}</span></li>)}</ul></section>;
}
export function TrashedContact({card,busy,heading,onRestore,onCancel,onDelete}){
 return <section className="panel editor" aria-label="Contact in Trash"><TaskBar title="In Trash" heading={heading}><button type="button" disabled={busy} onClick={onCancel}>Cancel</button><button type="button" className="primary" aria-label="Restore from Trash" disabled={busy} onClick={onRestore}>Restore</button></TaskBar>
  <Contents card={card} note={card.archived?["archive","Returns to Archived"]:undefined}/><p className="quiet">Contacts stay in Trash until you delete them. Other contacts apps may still show them.</p>
  <div className="last"><button type="button" className="danger" disabled={busy} onClick={onDelete}><Icon name="trash"/>Delete permanently</button></div></section>;
}
export function ManagePanel({cards,groups,first,busy,onCancel,onApply}){
 const actions=[...availableActions(cards),...groupActions(cards,groups)];
 const [target,Target]=S("");
 const group=groups.find(g=>eligibleGroup(g)&&g.href===target);
 const targets=groups.filter(eligibleGroup);
 const [selected,Select]=S(first?.ids||[]),[action,Action]=S(first&&actions.some(([id])=>id===first.action)?first.action:actions[0][0]),[preview,Preview]=S(false);
 const groupAction=action.startsWith("group-");
 // A group is kept in one address book, so only people from the same one can be in it.
 const candidates=cards.filter(c=>groupAction?eligible(c)&&(!group||bookOf(c)===bookOf(group)):manageEligible(c,action));
 const chosen=candidates.filter(c=>selected.includes(c.href));
 return <section className="panel settings-panel task-page" aria-label="Manage contacts">
  <TaskBar title={preview?"Review changes":"Manage contacts"}>{preview?<button type="button" aria-label="Back to selection" disabled={busy} onClick={()=>Preview(false)}>Back</button>:<button type="button" aria-label="Cancel management" disabled={busy} onClick={onCancel}>Cancel</button>}<button type="button" className="primary" aria-label={preview?"Confirm changes":"Review selection"} disabled={busy||!chosen.length||groupAction&&!group} onClick={()=>preview?onApply(chosen,action,group):Preview(true)}>{preview?"Confirm":"Review"}</button></TaskBar>
  {!preview?<><div className="field-grid"><label>Action<select value={action} disabled={busy} onChange={e=>{Action(e.target.value);Select([]);Target("")}}>{actions.map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>{groupAction&&<label>Target group<select value={target} disabled={busy} onChange={e=>Target(e.target.value)}><option value="">Choose group</option>{targets.map(g=><option key={g.href} value={g.href}>{g.name}</option>)}</select></label>}</div>
   <div className="row between"><p aria-live="polite">{chosen.length} of {MANAGE_LIMIT} maximum selected</p><div><button type="button" disabled={busy} onClick={()=>Select(candidates.slice(0,MANAGE_LIMIT).map(c=>c.href))}>Select first {MANAGE_LIMIT}</button><button type="button" disabled={busy||!chosen.length} onClick={()=>Select([])}>Clear selection</button></div></div>
   <ul className="pick">{candidates.map(c=><li key={c.href}><label><input type="checkbox" checked={selected.includes(c.href)} disabled={busy||!selected.includes(c.href)&&chosen.length>=MANAGE_LIMIT} onChange={e=>Select(v=>e.target.checked?[...v,c.href]:v.filter(h=>h!==c.href))}/><Avatar card={c}/><span>{c.name}</span></label></li>)}</ul></>
  :<><p className="lead"><strong>{actions.find(([id])=>id===action)[1]}</strong>{groupAction&&<>: {group?.name}. One conditional group update. Contact records are not changed.</>}{action==="restore"&&<>. Each contact returns to its previous active or archived state.</>}</p><p className="quiet">Nobody is deleted. If one change fails, the rest are not tried, and you see how far it got.</p>
   <ul className="people">{chosen.map(c=><li key={c.href}><Avatar card={c}/><strong>{c.name}</strong></li>)}</ul></>}
 </section>;
}

// Browsers offer to save a filled password field that leaves the page. A backup passphrase is not this website's password, so it is emptied first.
const wipe=form=>form?.querySelectorAll("input[type=password]").forEach(i=>{i.value="";});
export function BackupPanel({bookName,disabled,onExport}){
 const [expanded,Expand]=S(false),[pass,Pass]=S(""),[again,Again]=S("");
 function clear(form){wipe(form);Pass("");Again("");Expand(false)}
 return !expanded?<div className="setting"><div><strong>Encrypted backup</strong><p>One file with everything in {bookName}, locked with a passphrase.</p></div><button type="button" aria-label="Encrypted backup" disabled={disabled} onClick={()=>Expand(true)}>Create</button></div>:<form className="setting-form" onSubmit={e=>{e.preventDefault();if(disabled||pass.length<12||pass.length>256||pass!==again)return;const secret=pass;clear(e.currentTarget);onExport(secret)}}>
 <h3>Encrypted backup of {bookName}</h3><p className="quiet">Everything in this address book goes in: people, groups, archived people and Trash. Nobody can read the file without the passphrase.</p>
 <p><strong>A lost passphrase cannot be recovered.</strong> Use at least 12 characters, and not the password you sign in with.</p>
 <label>Backup passphrase<input type="password" autoComplete="new-password" minLength={12} maxLength={256} value={pass} onChange={e=>Pass(e.target.value)} required disabled={disabled}/></label>
 <label>Confirm backup passphrase<input type="password" autoComplete="new-password" minLength={12} maxLength={256} value={again} onChange={e=>Again(e.target.value)} required disabled={disabled}/></label>
 {again&&pass!==again&&again.length>=pass.length&&<p className="problem">The two passphrases are different.</p>}
 <div className="row"><button className="tonal" disabled={disabled||pass.length<12||pass.length>256||pass!==again}>Encrypt and save</button><button type="button" disabled={disabled} onClick={e=>clear(e.currentTarget.form)}>Cancel backup</button></div></form>;
}
export function RecoveryPanel({bookName,disabled,onPreview,onRestore,onGroup}){
 const [file,File]=S(null),[pass,Pass]=S(""),[review,Review]=S(null);
 function clear(form){wipe(form);File(null);Pass("");Review(null)}
 const missing=review?.plan.ready.length,left=review&&review.data.unsupported+review.data.groups-review.data.groupCards.length;
 return <div className="setting-form recovery">{!review?<form onSubmit={e=>{e.preventDefault();if(disabled||!file||pass.length<12||pass.length>256)return;const selected=file,secret=pass;clear(e.currentTarget);onPreview(selected,secret,Review);}}>
 <div className="setting"><div><strong>Recover from a backup</strong><p>The file is opened here first. You review it before anything is added to {bookName}.</p></div><label className="file-button" aria-disabled={disabled}><Icon name="folder"/>{file?"Change file":"Choose file"}<input id="encrypted-recovery-file" aria-label="Encrypted backup file" type="file" accept=".gccbackup,application/octet-stream" disabled={disabled} onChange={e=>{File(e.target.files?.[0]||null);e.target.value="";Pass("");}}/></label></div>
 {file&&<><p className="quiet">Backup selected.</p><label>Recovery passphrase<input type="password" autoComplete="off" minLength={12} maxLength={256} value={pass} onChange={e=>Pass(e.target.value)} required disabled={disabled}/></label>
 <div className="row"><button className="tonal" disabled={disabled||pass.length<12||pass.length>256}>Unlock and review</button><button type="button" disabled={disabled} onClick={e=>clear(e.currentTarget.form)}>Cancel recovery</button></div></>}</form>:<>
 <h3>What is in this backup</h3><p>{missing?missing+(missing===1?" person is":" people are")+" missing from "+bookName+". "+review.plan.skipped.length+" already here.":"Nobody is missing. Everyone in this backup is already in "+bookName+"."}</p>
 {left>0&&<p className="quiet">{left} {left===1?"entry":"entries"} in this backup can't be recovered by this app.</p>}
 <ul className="people">{[...review.data.contacts].sort(byName).map(c=>{const skip=review.plan.skipped.some(x=>x.uid===c.uid);return <li key={c.uid}><Avatar card={c}/><strong>{c.name}</strong><span className={"badge"+(skip?"":" on")}>{skip?"Already here":"Add"}</span></li>;})}</ul>
 {missing>0&&<p className="quiet">{withinRecoveryLimits(review.plan.ready)?"Only the missing people are added, just as they were, also when they were archived or in Trash. Nobody is overwritten. If one fails, the rest stop.":"That is more than this app can recover at once: at most 50 people and 4 MB."}</p>}
 <div className="row">{missing>0&&<button type="button" className="tonal" disabled={disabled||!withinRecoveryLimits(review.plan.ready)} onClick={()=>{const ready=review.plan.ready;clear();onRestore(ready)}}>Restore missing people</button>}<button type="button" disabled={disabled} onClick={()=>clear()}>Close backup</button></div>
 {review.groupPlans.length>0&&<><h3>Groups</h3>{missing>0&&review.groupPlans.some(g=>!g.ready&&g.status!=="Already here")&&<p className="quiet">Restore the missing people first. Then open this backup again to bring back their groups.</p>}<ul className="people">{review.groupPlans.map(plan=><li key={plan.group.uid}><Avatar card={plan.group}/><div><strong>{plan.group.name}</strong><small>{plan.ready?plan.members.length?plan.members.map(c=>c.name).join(", "):"Nobody in it":plan.status}</small></div>{plan.ready&&<button type="button" aria-label={"Restore group: "+plan.group.name} disabled={disabled} onClick={()=>{clear();onGroup(plan)}}>Restore</button>}</li>)}</ul></>}</>}
 </div>;
}
export function About({newer,onNewer}){
 const repo="https://github.com/GoreeCloud/contacts",out={target:"_blank",rel:"noopener noreferrer"};
 return <section><div className="about"><img src="/assets/contacts-icon.svg" alt="" width="56" height="56"/><div><strong>GoreeCloud Contacts 0.1.31</strong><p>Development preview · Web</p></div></div>
  {newer&&<Strip icon="sparkle" title="A new version is ready" text="It starts by itself the next time you open Contacts. If you start it now, you sign in again to sync."><button type="button" onClick={onNewer}>Start it now</button></Strip>}
  <ul className="links"><li><a href={repo+"/blob/main/README.md"} {...out}>Help and features<Icon name="external"/></a></li><li><a href={repo+"/issues/new"} {...out}>Report a problem or ask for a feature<Icon name="external"/></a></li><li><a href={repo} {...out}>Source code<Icon name="external"/></a></li><li><a href={repo+"/blob/main/LICENSE"} {...out}>License<Icon name="external"/></a></li><li><a href="/assets/keyline-LICENSE.txt" {...out}>Keyline Icons license<Icon name="external"/></a></li></ul>
  <p className="quiet">These links open GitHub, except the last. Reports there are public, so leave out names, numbers and addresses.</p></section>;
}
