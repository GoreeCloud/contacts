// Everything on the screen that has to do with two servers: marks, the letter tabs, comparing, linking, moving, and where contacts are kept.
// The parent owns every read and every write.
import React,{useState as S,useEffect,useId,useLayoutEffect,useMemo,useRef} from "react";
import {Avatar,Icon,IconButton,Menu} from "./ui.jsx";
import {Switch} from "./editor.jsx";
import {PLACES,ORDER,differences,suggestions,cardId,bookOf} from "./places.js";
import {primaryLine} from "./cards.js";
import {formatDay} from "./person.js";
import {shortRead} from "./read-status.js";

// A square for DAV, a circle for Radicale, so that the shape tells them apart without color. Beside a name the picture stays silent.
export const Mark=({place,label=""})=><img className={"mark mark-"+place} src={"/assets/mark-"+place+".svg"} alt={label}/>;
export function Marks({person,silent=[]}){
 return <span className="marks">{person.places.map(p=><span key={p} className={silent.includes(p)?"faded":undefined}><Mark place={p}/></span>)}<span className="sr-only">{person.linked?"In DAV and Radicale":"In "+PLACES[person.main.place]}{person.places.filter(p=>silent.includes(p)).map(p=>", "+PLACES[p]+" is not answering")}</span></span>;
}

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

// A box over the page, on the dialog of GoreeCloud UI. Escape and a click beside it close it without doing anything.
export function Sheet({label,className="",onClose,children}){
 const box=useRef(null);
 useLayoutEffect(()=>{const d=box.current;d.showModal();return()=>d.close();},[]);
 return <dialog ref={box} className={"gc-dialog question "+className} aria-label={label} onCancel={e=>{e.preventDefault();onClose();}} onClick={e=>{if(e.target===box.current)onClose();}}><div>{children}</div></dialog>;
}
export function ShowSheet({show,counts,books,onShow,onClose}){
 const rows=[["all",ORDER,"Both places","Everyone, once"],...ORDER.map(p=>[p,[p],PLACES[p],books[p].map(b=>b.name).join(", ")||"No address book"]),["both",ORDER,"In both","The linked ones"]];
 return <Sheet label="Show people from" className="show-sheet" onClose={onClose}><h2>Show people from</h2><ul>{rows.map(([id,marks,name,help])=><li key={id}><label><span className="marks">{marks.map(p=><Mark key={p} place={p}/>)}</span><span><strong>{name}</strong><small>{help}</small></span><small>{counts[id]}</small><input type="radio" name="show" checked={show===id} onChange={()=>{onShow(id);onClose();}}/></label></li>)}</ul></Sheet>;
}

// The line under a person's name: which server and which address book, and what can be done about the other one.
export function KeptIn({person,bookName,silent,busy,onCompare,onCopy,canCopy}){
 const count=person.linked?differences(person).length:0;
 return <section className="kept" aria-label="Kept in">{person.cards.map((c,i)=><React.Fragment key={c.place}>{i>0&&<span className="joint"><Icon name="link"/></span>}<div className={silent.includes(c.place)?"faded-mark":undefined}><Mark place={c.place}/><span><strong>{PLACES[c.place]}{silent.includes(c.place)&&", not answering"}</strong><small>{bookName(c)}</small></span></div></React.Fragment>)}<span className="spacer"/>
  {person.linked?count?<button type="button" className="tonal" disabled={busy} aria-label={"Compare "+count+(count===1?" difference":" differences")} onClick={onCompare}>Compare {count}<span className="wide-only"> {count===1?"difference":"differences"}</span></button>:<small>The same in both</small>:canCopy&&<button type="button" className="tonal" disabled={busy} onClick={onCopy}>Copy to {PLACES[person.main.place==="dav"?"radicale":"dav"]}</button>}</section>;
}

const ICONS={phone:"phone",email:"mail",website:"globe",address:"map-pin",relationship:"heart",name:"contacts",nickname:"contacts",title:"briefcase",org:"briefcase",birthday:"cake",anniversary:"heart",note:"sticky-note",photo:"camera"};
export function Compare({person,bookName,busy,heading,onSave,onClose,onSplit}){
 const diffs=differences(person),[taken,Take]=S({}),said=(d,p)=>["birthday","anniversary"].includes(d.field)?formatDay(d[p]):d[p];
 const set=(id,place)=>Take(t=>{const n={...t};if(place&&n[id]!==place)n[id]=place;else delete n[id];return n;});
 const chosen=Object.keys(taken).filter(id=>diffs.some(d=>d.id===id)).length;
 return <article className="person compare" aria-labelledby="compare-name"><header className="cover slim"><div className="person-bar"><IconButton icon="arrow-left" label={"Back to "+person.main.name} onClick={onClose}/><h2 id="compare-name" ref={heading} tabIndex={-1}>{person.main.name}</h2><Avatar card={person.main} large/></div></header><div className="sheet"><h3 className="big">{diffs.length?diffs.length+(diffs.length===1?" difference":" differences"):"No differences"}</h3><p className="quiet">{diffs.length?"Nothing changes until you save.":"Both places say the same."}</p>
  {diffs.length>0&&<table><thead><tr><th scope="col">Detail</th>{person.cards.map(c=><th scope="col" key={c.place}><span className="where"><Mark place={c.place}/><span>{PLACES[c.place]}<small>{bookName(c)}</small></span></span></th>)}<th scope="col"><span className="sr-only">What to do</span></th></tr></thead><tbody>{diffs.map(d=><tr key={d.id}><th scope="row"><span><Icon name={ICONS[d.field]}/>{d.label}</span></th>
   {person.places.map(p=><td key={p} data-place={PLACES[p]}><Mark place={p}/>{d.kind==="choose"?<label className="pick-one"><input type="radio" name={d.id} checked={taken[d.id]===p} disabled={busy} onChange={()=>set(d.id,p)}/>{said(d,p)}</label>:d[p]?<strong>{said(d,p)}</strong>:<span className="quiet">Not there</span>}</td>)}
   <td>{d.kind==="choose"?taken[d.id]?<button type="button" disabled={busy} onClick={()=>set(d.id)}>Leave both</button>:<small>Choose one for both</small>:<button type="button" className={taken[d.id]?"primary":"tonal"} aria-pressed={!!taken[d.id]} disabled={busy} onClick={()=>set(d.id,d.from)}>{taken[d.id]&&<Icon name="check"/>}Copy to {PLACES[person.places.find(p=>p!==d.from)]}</button>}</td></tr>)}</tbody></table>}
  <div className="last plain-last">{diffs.length>0&&<button type="button" className="primary" disabled={busy||!chosen} onClick={()=>onSave(Object.fromEntries(Object.entries(taken).filter(([id])=>diffs.some(d=>d.id===id))))}>Save in both</button>}<button type="button" disabled={busy} onClick={onClose}>{diffs.length?"Leave as they are":"Back"}</button><span className="spacer"/><button type="button" disabled={busy} onClick={onSplit}>Show as two people</button></div></div></article>;
}

// Where a new contact goes. It is always visible before anything is saved.
export function SaveIn({where,books,group,busy,onChange}){
 const places=ORDER.toReversed().filter(p=>books[p]?.length),options=[...places,...(!group&&places.length>1?["both"]:[])];
 if(options.length<2&&(!places.length||books[places[0]].length<2))return null;
 const used=where.place==="both"?places:places.filter(p=>p===where.place);
 return <fieldset className="save-in"><legend>Save in</legend>{options.length>1&&<div className="choices">{options.map(o=><label key={o}><input type="radio" name="save-in" checked={where.place===o} disabled={busy} onChange={()=>onChange({...where,place:o})}/><span className="marks">{(o==="both"?ORDER:[o]).map(p=><Mark key={p} place={p}/>)}</span><span><strong>{o==="both"?"Both":PLACES[o]}</strong><small>{o==="both"?"Shown once":books[o].find(b=>b.href===where.books[o])?.name}</small></span></label>)}</div>}
  {used.filter(p=>books[p].length>1).map(p=><label key={p} className="book-choice">Address book{places.length>1&&" in "+PLACES[p]}<select value={where.books[p]} disabled={busy} onChange={e=>onChange({...where,books:{...where.books,[p]:e.target.value}})}>{books[p].map(b=><option key={b.href} value={b.href}>{b.name}</option>)}</select></label>)}</fieldset>;
}

// Pairs that look alike. The two pictures slide together when a pair is linked.
export function SamePerson({cards,busy,joining,onLink,onApart}){
 // While two pictures join, the row stays, although the two are linked already.
 const now=useMemo(()=>suggestions(cards),[cards]),list=useRef(null),[pairs,Pairs]=S(now);
 useLayoutEffect(()=>{if(!joining)Pairs(now);},[now,joining]);
 useLayoutEffect(()=>{const row=joining&&list.current?.querySelector(".joining");if(!row||window.matchMedia("(prefers-reduced-motion: reduce)").matches)return;
  const r=row.getBoundingClientRect();
  [...row.querySelectorAll(".avatar")].forEach((a,i)=>{const b=a.getBoundingClientRect(),to="translate("+(r.left+r.width/2-b.left-b.width/2)+"px,"+(r.top+r.height/2-b.top-b.height/2)+"px)";
   a.animate(i?[{transform:"none"},{transform:to,offset:.6,opacity:1},{transform:to,offset:.62,opacity:0},{transform:to,opacity:0}]:[{transform:"none"},{transform:to,offset:.6},{transform:to+" scale(1.12)",offset:.78},{transform:to}],{duration:850,easing:"cubic-bezier(.5,0,.2,1)",fill:"forwards"});});
 },[joining]);
 return <><p className="lead">{pairs.length?(pairs.length===1?"1 pair looks alike.":pairs.length+" pairs look alike.")+" Linking shows them once. Nothing is merged or deleted, and you can undo it.":"Nobody in DAV looks like somebody in Radicale who isn't linked yet."}</p>
  {pairs.length>0&&<><div className="pair-head" aria-hidden="true"><span><Mark place="dav"/>DAV</span><span><Mark place="radicale"/>Radicale</span></div><ul className="pairs" ref={list}>{pairs.map(p=><li key={p.id} className={joining===p.id?"joining":undefined}><div className="one"><Avatar card={p.dav}/><span><strong>{p.dav.name}</strong><small>{primaryLine(p.dav)}</small></span></div><p><Icon name="link"/>{p.reason}</p><div className="one"><Avatar card={p.radicale}/><span><strong>{p.radicale.name}</strong><small>{primaryLine(p.radicale)}</small></span></div><div className="row"><button type="button" className="tonal" aria-label={"Link "+p.dav.name+" in DAV and "+p.radicale.name+" in Radicale"} disabled={busy||!!joining} onClick={()=>onLink(p)}>Link</button><button type="button" aria-label={"Keep "+p.dav.name+" and "+p.radicale.name+" apart"} disabled={busy||!!joining} onClick={()=>onApart(p)}>Keep apart</button></div></li>)}</ul></>}</>;
}

// Copying or moving to the other server. Moving means: saved there, checked there, and only then in Trash here.
export function MoveSheet({people,books,onAnswer}){
 const id=useId(),targets=ORDER.flatMap(p=>books[p].map(b=>({...b,place:p}))),fits=t=>people.filter(x=>!x.linked&&!x.places.includes(t.place));
 const open=targets.filter(t=>fits(t).length).sort((a,b)=>fits(b).length-fits(a).length),[to,To]=S(open[0]&&open[0].place+":"+open[0].href);
 const target=open.find(t=>t.place+":"+t.href===to),going=target?fits(target):[],left=people.length-going.length,from=target&&(target.place==="dav"?"radicale":"dav"),names=going.map(p=>p.main.name),many=going.length!==1;
 if(!target)return <Sheet label="Copy or move" onClose={()=>onAnswer(null)}><h2>There is nowhere to move them</h2><p>They are in both places already, or the other place can't take them right now.</p><div className="gc-dialog__actions"><button type="button" onClick={()=>onAnswer(null)}>Close</button></div></Sheet>;
 return <Sheet label={"Move to "+PLACES[target.place]} className="move" onClose={()=>onAnswer(null)}><div className="from-to" aria-hidden="true"><Mark place={from}/><Icon name="arrow-left"/><Mark place={target.place}/></div><h2>Move {many?going.length+" people":names[0]} to {PLACES[target.place]}?</h2>
  <p>{names.length>3?names.slice(0,3).join(", ")+" and "+(names.length-3)+" more":names.length>1?names.slice(0,-1).join(", ")+" and "+names.at(-1):names[0]} {many?"are":"is"} saved in {PLACES[target.place]} and checked. Only then {many?"do they go":"does the contact go"} to Trash in {PLACES[from]}. Groups stay where they are.{left>0&&" "+left+(left===1?" other person is":" other people are")+" there already."}</p>
  <fieldset><legend>Address book</legend>{open.map(t=>{const v=t.place+":"+t.href;return <label key={v}><input type="radio" name={id} checked={to===v} onChange={()=>To(v)}/><span>{t.name}</span>{open.some(o=>o.place!==t.place)&&<Mark place={t.place} label={PLACES[t.place]}/>}</label>;})}</fieldset>
  <div className="gc-dialog__actions"><button type="button" onClick={()=>onAnswer(null)}>Cancel</button><button type="button" onClick={()=>onAnswer({target,people:going,move:false})}>Copy instead</button><button type="button" className="primary" onClick={()=>onAnswer({target,people:going,move:true})}>Move</button></div></Sheet>;
}

// Signing in to one server. The password goes from the form to its own server and is forgotten by the page.
export function SignInForm({place,server,busy,ask,onLogin,label="Sign in",primary}){
 return <form className="login" onSubmit={e=>{e.preventDefault();const form=e.currentTarget,data=new FormData(form);onLogin(place,ask?data.get("server"):server,data.get("username"),data.get("password"),()=>{form.elements.password.value="";});}}>
  {ask&&<label>Server<input name="server" type="text" inputMode="url" autoComplete="url" autoCapitalize="none" spellCheck={false} maxLength={300} placeholder="carddav.example" required/></label>}
  <div className="field-grid"><label>Username<input name="username" autoComplete={"section-"+(place||"contacts")+" username"} autoCapitalize="none" spellCheck={false} required/></label><label>{place==="dav"?"Device password":"Password"}<input name="password" type="password" autoComplete={"section-"+(place||"contacts")+" current-password"} required/></label></div>
  <button className={primary?"primary":"tonal"} aria-label={place&&!primary?"Sign in to "+PLACES[place]:undefined} disabled={busy}>{label}</button></form>;
}

export function PlacesSettings({known,links,data,hidden,cards,busy,newIn,marks,onNewIn,onMarks,onHide,onRefresh,onLeave,onLogin}){
 const two=known.length>1,ready=place=>data[place]?.read.phase==="ready";
 return <>{known.map(({place,server})=>{const link=links.find(l=>l.place===place),d=data[place];return <section className="server" key={place} aria-label={PLACES[place]}><div className="server-head">{two?<Mark place={place}/>:<Icon name="contacts"/>}<div><h3>{two?PLACES[place]:server.slice(8)}</h3><p>{link?(two?server.slice(8)+", signed":"Signed")+" in as "+link.user:server.slice(8)}</p></div>{link&&<span className={"state "+(ready(place)?"good":"bad")}><Icon name={ready(place)?"check":"refresh-cw"}/>{ready(place)?shortRead(d.read).replace("Updated","Up to date,"):shortRead(d.read)}</span>}
   {link&&<Menu icon="more" label={"More for "+PLACES[place]} disabled={busy}><button type="button" onClick={()=>onRefresh(link)}><Icon name="refresh-cw"/>Refresh address books</button>{two&&<button type="button" onClick={()=>onLeave(link)}><Icon name="log-out"/>Sign out of {PLACES[place]}</button>}</Menu>}</div>
   {link?<ul>{d.books.map(b=>{const id=place+":"+b.href,n=cards.filter(c=>c.place===place&&!c.group&&!c.trashed&&bookOf(c)===b.href).length;return <li key={id}><Icon name="contacts"/><Switch label={<>{b.name} <small>{n===1?"1 person":n+" people"}{!b.writable&&", read only"}</small></>} checked={!hidden.includes(id)} disabled={busy} onChange={e=>onHide(id,!e.target.checked)}/></li>;})}{!d.books.length&&<li className="nothing">No address book here yet.</li>}</ul>
   :<><p className="quiet">{place==="dav"?"Use a password that you made for this app in DAV, not the one of your account.":"Your password stays in this browser tab."}</p><SignInForm place={place} server={server} busy={busy} onLogin={onLogin} label="Sign in"/></>}</section>;})}
  {links.length>1&&<><Choose title="New contacts go to" help="You can choose another place each time." name="new-in" value={newIn} onChange={onNewIn} options={[["radicale","Radicale"],["dav","DAV"],["both","Both"],["ask","Ask me"]]}/><Choose title="Marks in the list" help="They show where each person is kept." name="marks" value={marks} onChange={onMarks} options={[["always","Always"],["two","With two places"],["never","Never"]]}/></>}</>;
}
function Choose({title,help,name,value,options,onChange}){
 return <fieldset className="choose"><legend>{title}</legend><p className="quiet">{help}</p><div className="choices">{options.map(([id,label])=><label key={id}><input type="radio" name={name} checked={value===id} onChange={()=>onChange(id)}/><strong>{label}</strong></label>)}</div></fieldset>;
}
