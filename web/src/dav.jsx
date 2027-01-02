// The letter tabs, where a new contact goes, and the account at GoreeCloud DAV. The parent owns every read and every write.
import React,{useState as S,useLayoutEffect,useRef} from "react";
import {Icon,IconButton} from "./ui.jsx";
import {Switch} from "./editor.jsx";
import {bookOf} from "./book.js";
import {shortRead} from "./read-status.js";

// The thumb index of an address book. Neighbouring letters share a tab when the window is too low for one each, so a tab is never too small to hit.
export function LetterTabs({jumps,current,onJump}){
 const box=useRef(null),[room,Room]=S(12);
 useLayoutEffect(()=>{const measure=()=>Room(Math.max(1,Math.floor((box.current.clientHeight+5)/49)));measure();const o=new ResizeObserver(measure);o.observe(box.current);return()=>o.disconnect();},[]);
 const each=Math.ceil(jumps.length/room)||1,tabs=[];
 for(let i=0;i<jumps.length;i+=each)tabs.push(jumps.slice(i,i+each));
 return <div className="tabs" ref={box} role="group" aria-label="Jump to a letter">{tabs.map(t=>{const first=t[0][0],last=t.at(-1)[0];return <button type="button" key={first} className={t.some(([l])=>l===current)?"current":undefined} aria-label={"Go to "+first+(t.length>1?" to "+last:"")} onClick={()=>onJump(t[0][1])}>{t.length<3?t.map(([l])=>l).join(""):first+"–"+last}</button>;})}</div>;
}
// The same on a phone, as one strip that follows the finger. "Jump to section" in the menu does it without a finger.
export function LetterStrip({jumps,onJump}){
 const at=e=>{const r=e.currentTarget.getBoundingClientRect(),i=Math.floor((e.clientY-r.top)/r.height*jumps.length);const j=jumps[Math.min(jumps.length-1,Math.max(0,i))];if(j)onJump(j[1],false);};
 return <div className="strip-letters" aria-hidden="true" onPointerDown={e=>{e.currentTarget.setPointerCapture(e.pointerId);at(e);}} onPointerMove={e=>{if(e.buttons)at(e);}}>{jumps.map(([l])=><span key={l}>{l}</span>)}</div>;
}

// Which address book a new contact goes into. It is always visible before anything is saved, when there is a choice.
export function SaveIn({value,books,busy,onChange}){
 if(books.length<2)return null;
 return <fieldset className="save-in"><legend>Save in</legend><label className="book-choice">Address book<select value={value} disabled={busy} onChange={e=>onChange(e.target.value)}>{books.map(b=><option key={b.href} value={b.href}>{b.name}</option>)}</select></label></fieldset>;
}

// Signing in to DAV. The password goes from the form to its own server and is forgotten by the page.
export function SignInForm({server,busy,ask,onLogin}){
 return <form className="login" onSubmit={e=>{e.preventDefault();const form=e.currentTarget,data=new FormData(form);onLogin(ask?data.get("server"):server,data.get("username"),data.get("password"),()=>{form.elements.password.value="";});}}>
  {ask&&<label>DAV address<input name="server" type="text" inputMode="url" autoComplete="url" autoCapitalize="none" spellCheck={false} maxLength={300} placeholder="dav.example" required/></label>}
  <div className="field-grid"><label>Username<input name="username" autoComplete="username" autoCapitalize="none" spellCheck={false} required/></label><label>Device password<input name="password" type="password" autoComplete="current-password" required/></label></div>
  <button className="primary" disabled={busy}>Sign in</button></form>;
}

export function DavSettings({link,data,hidden,busy,onHide,onRefresh}){
 const ready=data.read.phase==="ready";
 return <section className="server" aria-label="GoreeCloud DAV"><div className="server-head"><img className="mark" src="/assets/mark-dav.svg" alt=""/><div><h3>GoreeCloud DAV</h3><p>{link.client.origin.slice(8)+", signed in as "+link.user}</p></div><span className={"state "+(ready?"good":"bad")}><Icon name={ready?"check":"refresh-cw"}/>{shortRead(data.read).replace("Updated","Up to date,")}</span>
   <IconButton icon="refresh-cw" label="Refresh address books" disabled={busy} onClick={onRefresh}/></div>
   <ul>{data.books.map(b=>{const n=data.cards.filter(c=>!c.group&&!c.trashed&&bookOf(c)===b.href).length;return <li key={b.href}><Icon name="contacts"/><Switch label={<>{b.name} <small>{n===1?"1 person":n+" people"}{!b.writable&&", read only"}</small></>} checked={!hidden.includes(b.href)} disabled={busy} onChange={e=>onHide(b.href,!e.target.checked)}/></li>;})}{!data.books.length&&<li className="nothing">No address book here yet. Add one in DAV.</li>}</ul></section>;
}
