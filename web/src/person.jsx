// One person or one group, large and read only. Every change goes through the editor or an explicit button.
import React,{useState as S,useEffect,useRef} from "react";
import {Avatar,Icon,IconButton,Menu} from "./ui.jsx";
import {contactLinks,headline} from "./person.js";
import {PLACES,bookOf,cardId,personFacts,personGroups} from "./places.js";
import {Mark} from "./places.jsx";

export function ShareFields({card,share,busy,onStart,onChange,onSave,onCancel}){
 return <fieldset className="share"><legend>Share saved contact</legend>{!share?<button type="button" disabled={busy} onClick={onStart}>Prepare contact share</button>:<><p>The file always has the name, {card.name}. Choose what else goes in. Notes, addresses, dates and groups are never included. Anyone who gets the file can read it.</p>{[["email","Include email addresses"],["phone","Include phone numbers"],["org","Include organization"]].map(([field,label])=><label className="check" key={field}><input type="checkbox" checked={share[field]} onChange={e=>onChange({...share,[field]:e.target.checked})}/>{label}{share[field]&&<small>{Array.isArray(card[field])?card[field].join(", "):card[field]||"(empty)"}</small>}</label>)}<button type="button" disabled={busy} onClick={onSave}>Export selected fields</button><button type="button" disabled={busy} onClick={onCancel}>Cancel sharing</button></>}</fieldset>;
}

function CopyButton({value,what}){
 const [state,State]=S("");
 useEffect(()=>{if(!state)return;const t=setTimeout(()=>State(""),2000);return()=>clearTimeout(t);},[state]);
 async function copy(){try{await navigator.clipboard.writeText(value);State("Copied");}catch{State("Could not copy");}}
 return <span className="copy"><span aria-live="polite" className="copied">{state}</span><IconButton icon={state==="Copied"?"check":"copy"} label={"Copy "+what} onClick={copy}/></span>;
}

export function PersonView({person,cards,groups,busy,frozen,showPhotos,share,heading,marks,kept,note,onBack,onEdit,onFavorite,onArchive,onTrash,onSplit,onOpen,onGroup,shareProps}){
 const card=person.main,links=card.group?{}:contactLinks(card),rows=card.group?[]:personFacts(person),memberships=card.group?[]:personGroups(person,groups);
 const members=card.group?cards.filter(c=>!c.group&&!c.trashed&&c.uid&&c.place===card.place&&bookOf(c)===bookOf(card)&&card.members.includes(c.uid)).sort((a,b)=>a.name.localeCompare(b.name)):[];
 const missing=card.group?card.members.length-members.length:0,about=card.group?members.length+(members.length===1?" person":" people"):headline(card);
 const cut=card.name.trim().lastIndexOf(" "),locked=busy||frozen,notes=[...new Set(person.cards.map(c=>c.note?.trim()).filter(Boolean))];
 return <article className="person" aria-labelledby="person-name"><header className="cover">
  <div className="person-bar"><IconButton icon="arrow-left" label="Back to list" className="narrow-only" onClick={onBack}/><span className="spacer"/>
   {!card.group&&<IconButton icon="star" solid={card.favorite} label={card.favorite?"Remove from favorites":"Add to favorites"} disabled={locked} onClick={onFavorite}/>}
   <IconButton icon="edit" label="Edit" disabled={locked} onClick={onEdit}/>
   {!card.group&&<Menu icon="more" label="More for this contact" disabled={locked}><button type="button" onClick={onArchive}><Icon name="archive"/>{card.archived?"Return from archive":"Archive"}</button>{person.linked&&<button type="button" onClick={onSplit}><Icon name="link"/>Show as two people</button>}<button type="button" className="danger" onClick={onTrash}><Icon name="trash"/>Move to Trash</button></Menu>}
  </div>
  <div className="person-head"><div><h2 id="person-name" ref={heading} tabIndex={-1}>{cut>0?<>{card.name.trim().slice(0,cut)} <span>{card.name.trim().slice(cut+1)}</span></>:card.name}</h2>{card.nickname?.trim()&&<p>“{card.nickname.trim()}”</p>}{about&&<p>{about}</p>}{card.archived&&<p className="tag"><Icon name="archive"/>Archived</p>}</div><Avatar card={card} large show={showPhotos}/></div>
  {!card.group&&<div className="actions">
   {links.call&&<a href={"tel:"+links.call}><span><Icon name="phone"/></span>Call</a>}
   {links.message&&<a href={"sms:"+links.message}><span><Icon name="message"/></span>Message</a>}
   {links.email&&<a href={"mailto:"+links.email}><span><Icon name="mail"/></span>Email</a>}
   <button type="button" disabled={busy} aria-expanded={!!share} onClick={share?shareProps.onCancel:shareProps.onStart}><span><Icon name="share"/></span>Share</button>
  </div>}</header>
  <div className="sheet">{kept}
  {note&&<p className="quiet standing">{note}</p>}
  {share&&!card.group&&<ShareFields card={card} share={share} busy={busy} {...shareProps}/>}
  {rows.length>0&&<ul className="facts">{rows.map((r,i)=><li key={i}><Icon name={r.icon}/><div>{r.href?<a href={r.href} {...(r.external?{target:"_blank",rel:"noopener noreferrer"}:{})}>{r.shown}</a>:<strong>{r.shown}</strong>}<small>{r.label}{marks&&r.only&&", only in "+PLACES[r.only]}</small></div>{marks&&r.only&&<Mark place={r.only}/>}<CopyButton value={r.value} what={r.copy+" "+r.value}/></li>)}</ul>}
  {!card.group&&!rows.length&&<p className="nothing">No phone number, email or other details yet.</p>}
  {person.cards.some(c=>c.unsupportedAddresses>0||c.unsupportedRelationships>0)&&<p className="quiet">This contact also has imported details that are kept but not shown here.</p>}
  {notes.length>0&&<section className="note"><h3>Note</h3>{notes.map(n=><p key={n}>{n}</p>)}</section>}
  {memberships.length>0&&<ul className="badges" aria-label="Groups">{memberships.map(g=><li key={cardId(g)}><button type="button" disabled={busy} onClick={()=>onGroup(g)}><Icon name="users"/>{g.name}{marks&&<Mark place={g.place} label={"in "+PLACES[g.place]}/>}</button></li>)}</ul>}
  {card.group&&(members.length?<ul className="members">{members.map(c=><li key={cardId(c)}><button type="button" disabled={busy} onClick={()=>onOpen(c)}><Avatar card={c} show={showPhotos}/><strong>{c.name}</strong></button></li>)}</ul>:<p className="nothing">Nobody is in this group yet. Choose Edit to add people.</p>)}
  {missing>0&&<p className="quiet">{missing===1?"1 member is":missing+" members are"} in Trash or not in this address book.</p>}
  {person.linked&&<p className="quiet">Shown once because you linked them. A change is saved in both places.</p>}</div>
 </article>;
}
