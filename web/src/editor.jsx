// Editing one contact or group. The parent owns the draft, every read and every write.
import React,{useState as S} from "react";
import {Avatar,Icon,IconButton} from "./ui.jsx";
import {ShareFields} from "./person.jsx";
import {addressLabels,addressTypes,relationTypes,newAddress,newRelationship} from "./details.js";
import {unfold,key,values,labeledRows,nameParts} from "./cards.js";
import {displayName} from "./names.js";
import {normalized} from "./directory.js";
import {cardPhoto,displayPhoto} from "./photo.js";
import {labelOptions,typeLabel,prefer} from "./labeled.js";
import {eligible,transferPlan} from "./transfer.js";
import {bookOf,cardId} from "./places.js";

// The bar stays at the top while the page scrolls, so the way out and the main action are always in reach.
export function TaskBar({title,heading,children}){
 return <header className="task-bar"><h2 ref={heading} tabIndex={-1}>{title}</h2><div>{children}</div></header>;
}
export function Switch({label,help,...input}){
 return <div className="switch"><label className="check"><input type="checkbox" {...input}/><span>{label}</span></label>{help&&<p>{help}</p>}</div>;
}
function Part({icon,title,children}){
 return <fieldset className="part"><legend><Icon name={icon}/>{title}</legend>{children}</fieldset>;
}
const AddButton=({children,...rest})=><button type="button" className="add" {...rest}><Icon name="plus"/>{children}</button>;

function NameEditor({card,busy,onChange,onDisplay}){
 const parts=nameParts(card);
 return <details className="name-details"><summary>Name details</summary>{!parts?<p>Advanced imported name is preserved; edit the display name separately.</p>:<div className="field-grid">
 {Object.entries({prefix:"Prefix",given:"First name",middle:"Middle name",family:"Last name",suffix:"Suffix"}).map(([key,label])=><label key={key}>{label}<input value={parts[key]} maxLength={300} disabled={busy} onChange={e=>onChange({...parts,[key]:e.target.value})}/></label>)}
 <button type="button" disabled={busy||!displayName(parts)} onClick={()=>onDisplay(displayName(parts))}>Use as display name</button></div>}</details>;
}
function LabeledEditor({card,kind,busy,onChange}){
 const isPhone=kind==="TEL",label=isPhone?"Phone numbers":"Email addresses",one=isPhone?"phone":"email",rows=labeledRows(card,kind);
 const current=rows.length?rows:[{value:"",type:"",source:null,editable:true}];
 const update=(i,next)=>onChange(current.map((r,j)=>j===i?{...r,...next}:r));
 return <Part icon={isPhone?"phone":"mail"} title={label}><ul className="value-rows">{current.map((row,i)=><li key={i}>
  <label className="value"><span className="sr-only">{label}{current.length>1?" "+(i+1):""}</span><input value={row.value} disabled={busy||!row.editable} placeholder={isPhone?"Number":"Address"} onChange={e=>update(i,{value:e.target.value})} type={row.editable?isPhone?"tel":"text":"text"} inputMode={isPhone?"tel":"email"} autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={500}/></label>
  {row.editable?<div className="value-options"><label><span className="sr-only">{isPhone?"Phone":"Email"} type</span><select value={row.type} disabled={busy} onChange={e=>update(i,{type:e.target.value})}>{labelOptions(kind).map(t=><option key={t} value={t}>{typeLabel(t)}</option>)}</select></label>
  <label className="prefer"><input type="checkbox" checked={!!row.preferred} disabled={busy} onChange={e=>onChange(prefer(current,i,e.target.checked))}/><Icon name="star" solid={!!row.preferred}/><span>Preferred<span className="sr-only"> {one}</span></span></label>
  {rows.length>0&&<IconButton icon="trash" label={"Remove "+one} disabled={busy} onClick={()=>onChange(current.filter((_,j)=>i!==j))}/>}</div>:<small>Advanced imported field. Kept as it is.</small>}
 </li>)}</ul><AddButton disabled={busy||current.filter(r=>r.source==null).length>=40} onClick={()=>onChange([...current,{value:"",type:"",source:null,editable:true}])}>Add {isPhone?"phone number":"email address"}</AddButton></Part>;
}
function PhotoEditor({card,busy,onSelect,onRemove}){
 const hasPhoto=card.photoEdit!=null?!!card.photoEdit:unfold(card.raw||"").some(l=>key(l)==="PHOTO");
 const replace=!card.raw||values(card.raw,"VERSION")[0]==="3.0";
 return <div className="photo-editor"><Avatar card={card} large/><div>
  <div className="photo-buttons"><label className="file-button" aria-disabled={busy||!replace}><Icon name="camera"/>{hasPhoto?"Change photo":"Add photo"}<input aria-label="Choose contact photo" id="contact-photo" type="file" accept="image/jpeg,image/png" disabled={busy||!replace} onChange={onSelect}/></label>
  {hasPhoto&&<button type="button" className="quiet-button" disabled={busy} onClick={onRemove}>Remove photo</button>}</div>
  <p className="quiet">{!replace?"The photo of this contact can't be changed here, because of the format it was saved in.":hasPhoto&&card.photoEdit==null&&!displayPhoto(cardPhoto(card.raw))?"Existing photo is retained but not displayed. Remote images are never loaded.":"JPEG or PNG. Made smaller here, and saved only when you save the contact."}</p>
 </div></div>;
}
function TransferPanel({source,cards,books,busy,onApply}){
 const own=source.place+":"+bookOf(source),[mode,Mode]=S(""),[target,Target]=S(""),[destination,Destination]=S(own);
 const candidates=cards.filter(c=>eligible(c)&&cardId(c)!==cardId(source)&&c.uid!==source.uid);
 const selected=candidates.find(c=>cardId(c)===target);
 let plan=null;
 try{if(mode==="copy"||mode==="combine"&&selected)plan=transferPlan(source,mode==="copy"?null:selected);}catch{}
 return <Part icon="copy" title="Copy or combine">{!mode?<div className="row"><button type="button" disabled={busy} onClick={()=>Mode("copy")}>Duplicate contact fields</button><button type="button" disabled={busy} onClick={()=>Mode("combine")}>Combine contact methods</button></div>:<>
 {mode==="copy"?<><label>Destination address book<select value={destination} onChange={e=>Destination(e.target.value)} disabled={busy}>{books.map(b=><option key={b.id} value={b.id}>{b.label}</option>)}</select></label><p className="quiet">Creates a new contact with a fresh UID, name, organization and supported phone/email fields only. No photos, notes, addresses, groups or other metadata. The original remains unchanged.</p></>:<><label>Receiving contact<select value={target} onChange={e=>Target(e.target.value)} disabled={busy}><option value="">Choose an active contact</option>{candidates.map(c=><option key={cardId(c)} value={cardId(c)}>{c.name}</option>)}</select></label><p className="quiet">Only missing supported phone/email fields are added. Existing target details and preferences stay unchanged. {source.name} is kept.</p></>}
 {plan&&<><p>{plan.phones.length} phone(s), {plan.emails.length} email(s) to add; {plan.skipped} duplicate or unsupported fields skipped.</p><ul className="plain">{[...plan.phones,...plan.emails].map((r,i)=><li key={i}><span>{r.value}</span><small>{typeLabel(r.type)}</small></li>)}</ul></>}
 <div className="row"><button type="button" className="tonal" disabled={busy||!plan||(mode==="copy"?!books.some(b=>b.id===destination):!plan.phones.length&&!plan.emails.length)} onClick={()=>onApply(source,mode==="copy"?null:selected,destination)}>{mode==="copy"?"Create copy":"Add methods"}</button><button type="button" disabled={busy} onClick={()=>{Mode("");Target("");Destination(own)}}>Cancel transfer</button></div></>}</Part>;
}
function MemberPicker({contacts,members,busy,onChange}){
 const [find,Find]=S(""),people=contacts.filter(c=>c.uid),known=people.filter(c=>members.includes(c.uid)).length,shown=people.filter(c=>normalized(c.name).includes(normalized(find)));
 return <Part icon="users" title="Group members">
  {people.length>8&&<label className="search"><Icon name="search"/><span className="sr-only">Find people</span><input type="search" value={find} placeholder="Find people" onChange={e=>Find(e.target.value)}/></label>}
  <p className="quiet" aria-live="polite">{known} selected{members.length>known&&" · "+(members.length-known)+" kept that "+(members.length-known===1?"is":"are")+" not in this address book"}</p>
  <ul className="pick">{shown.map(c=><li key={cardId(c)}><label><input type="checkbox" checked={members.includes(c.uid)} disabled={c.trashed||busy} onChange={e=>onChange(e.target.checked?[...members,c.uid]:members.filter(x=>x!==c.uid))}/><Avatar card={c}/><span>{c.name}{c.trashed?" (in Trash)":c.archived?" (archived)":""}</span></label></li>)}</ul>
  {!shown.length&&<p className="nothing">{people.length?"Nobody matches.":"This address book has no contacts yet."}</p>}</Part>;
}
// A calendar field for full dates. A partial or unusual imported date stays editable as text.
function DateField({label,value,onChange}){
 const full=!value||/^\d{4}-\d{2}-\d{2}$/.test(value);
 return <label>{label}<input type={full?"date":"text"} max={full?"9999-12-31":undefined} value={value} onChange={e=>onChange(e.target.value)}/></label>;
}

export function Editor({draft,edit,contacts,cards,books,busy,conflict,where,note,share,shareProps,heading,change,onSubmit,onCancel,onCheck,onLoadLatest,onPhoto,onTransfer,onRemove}){
 const detail=(field,index,next)=>change(field,draft[field].map((v,i)=>i===index?next:v));
 const remove=(field,index)=>change(field,draft[field].filter((_,i)=>i!==index));
 const pristine=edit&&JSON.stringify(draft)===JSON.stringify(edit),what=draft.group?"group":"contact";
 return <form className="panel editor" onSubmit={e=>{e.preventDefault();onSubmit();}}>
  <TaskBar title={(edit?"Edit ":"Create ")+what} heading={heading}><button type="button" disabled={busy} onClick={onCancel}>Cancel</button><button className="save" disabled={busy||!!conflict||where.missing}>Save</button></TaskBar>
  <div className="cover"><label className="big-field">Name<input required value={draft.name} onChange={e=>change("name",e.target.value)} maxLength={300} autoComplete="off" placeholder={draft.group?"New group":"New contact"}/></label>{!draft.group&&<PhotoEditor card={draft} busy={busy} onSelect={onPhoto} onRemove={()=>change("photoEdit","")}/>}</div>
  <div className="sheet">{where.choice}{note&&<p className="quiet standing">{note}</p>}
  {conflict&&<section className="warning" role="alert"><h3>Contact changed elsewhere</h3><p>Your draft is retained. Saving is blocked until you explicitly load the current server version.</p>{conflict.checked&&<p>{conflict.latest?"Server name: "+conflict.latest.name:"The original contact is missing or no longer editable."}</p>}<div className="row"><button type="button" disabled={busy} onClick={onCheck}>Check server version</button>{conflict.latest&&<button type="button" disabled={busy} onClick={onLoadLatest}>Discard draft and load server version</button>}</div></section>}
  {draft.group?<MemberPicker contacts={contacts} members={draft.members} busy={busy} onChange={v=>change("members",v)}/>:<>
   <NameEditor card={draft} busy={busy} onChange={v=>change("nameEdit",v)} onDisplay={v=>change("name",v)}/><div className="parts">
   <LabeledEditor card={draft} kind="TEL" busy={busy} onChange={v=>change("phoneEdits",v)}/>
   <LabeledEditor card={draft} kind="EMAIL" busy={busy} onChange={v=>change("emailEdits",v)}/>
   <Part icon="briefcase" title="Work"><div className="field-grid"><label>Job title<input value={draft.title} onChange={e=>change("title",e.target.value)} maxLength={300}/></label><label>Organization<input value={draft.org} onChange={e=>change("org",e.target.value)}/></label></div></Part>
   <Part icon="map-pin" title="Postal addresses">{draft.unsupportedAddresses>0&&<p className="quiet">{draft.unsupportedAddresses} advanced imported address(es) are preserved but not editable here.</p>}
    {draft.addresses.map((a,i)=><fieldset className="item" key={i}><legend>Address {i+1}</legend><div className="field-grid"><label>Address type<select value={a.type} onChange={e=>detail("addresses",i,{...a,type:e.target.value})}>{addressTypes.map(t=><option key={t} value={t}>{t?t[0].toUpperCase()+t.slice(1):"Other"}</option>)}</select></label>{addressLabels.map((label,j)=><label key={j}>{label}<input maxLength={500} value={a.parts[j]} onChange={e=>detail("addresses",i,{...a,parts:a.parts.map((v,k)=>k===j?e.target.value:v)})}/></label>)}</div><button type="button" className="quiet-button" disabled={busy} onClick={()=>remove("addresses",i)}><Icon name="trash"/>Remove address</button></fieldset>)}
    <AddButton disabled={busy||draft.addresses.length>=40} onClick={()=>change("addresses",[...draft.addresses,newAddress()])}>Add address</AddButton></Part>
   <Part icon="cake" title="Dates"><div className="field-grid"><DateField label="Birthday" value={draft.birthday} onChange={v=>change("birthday",v)}/><DateField label="Anniversary" value={draft.anniversary} onChange={v=>change("anniversary",v)}/></div></Part>
   <Part icon="heart" title="Relationships"><p className="quiet">Names only; no automatic reciprocal links or access permissions.{draft.unsupportedRelationships>0&&" "+draft.unsupportedRelationships+" advanced imported relationship(s) preserved."}</p>
    {draft.relationships.map((r,i)=><fieldset className="item" key={i}><legend>Relationship {i+1}</legend><div className="field-grid"><label>Relationship type<select value={r.type} onChange={e=>detail("relationships",i,{...r,type:e.target.value})}>{relationTypes.map(t=><option key={t} value={t}>{t[0].toUpperCase()+t.slice(1)}</option>)}</select></label><label>Related person<input maxLength={300} value={r.name} onChange={e=>detail("relationships",i,{...r,name:e.target.value})}/></label></div><button type="button" className="quiet-button" disabled={busy} onClick={()=>remove("relationships",i)}><Icon name="trash"/>Remove relationship</button></fieldset>)}
    <AddButton disabled={busy||draft.relationships.length>=40} onClick={()=>change("relationships",[...draft.relationships,newRelationship()])}>Add relationship</AddButton></Part>
   <Part icon="sticky-note" title="Notes and more"><label>Notes<textarea value={draft.note} onChange={e=>change("note",e.target.value)}/></label><label>Nickname<input value={draft.nickname} onChange={e=>change("nickname",e.target.value)} maxLength={300}/></label><label>Websites (one per line)<textarea rows={2} value={draft.websites.join("\n")} onChange={e=>change("websites",e.target.value.split("\n"))}/></label>
    <Switch label="Favorite contact" checked={draft.favorite} onChange={e=>change("favorite",e.target.checked)}/><Switch label="Archive contact" help="Hides this person from the list. You find them under Archived. Other contacts apps may still show them." checked={draft.archived} onChange={e=>change("archived",e.target.checked)}/></Part></div>
  </>}
  {eligible(edit)&&pristine&&<TransferPanel key={cardId(edit)} source={edit} cards={cards} books={books} busy={busy} onApply={onTransfer}/>}
  {edit&&!edit.group&&!conflict&&<ShareFields card={edit} share={share} busy={busy} {...shareProps}/>}
  {edit&&!conflict&&<div className="last"><button type="button" className="danger" disabled={busy} onClick={onRemove}><Icon name="trash"/>{edit.group?"Delete permanently":"Move to Trash"}</button></div>}</div>
 </form>;
}
