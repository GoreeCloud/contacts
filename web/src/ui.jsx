// Small first-party building blocks: icons, icon buttons, menus and avatars.
import React,{useState as S,useEffect,useId,useLayoutEffect,useMemo,useRef} from "react";
import {GC,KEYLINE} from "./icon-data.js";
import {cardPhoto,displayPhoto} from "./photo.js";
import {initials,tint} from "./person.js";

export function Icon({name,solid=false}){
 const shapes=GC[name]||KEYLINE[name];
 return <svg className={"icon"+(GC[name]?" icon-gc":"")+(solid?" icon-solid":"")} viewBox="0 0 24 24" aria-hidden="true" focusable="false">{shapes.map(([Tag,attrs],i)=><Tag key={i} {...attrs}/>)}</svg>;
}
export function IconButton({icon,label,solid=false,className="",...rest}){
 return <button type="button" className={"icon-button "+className} aria-label={label} title={label} {...rest}><Icon name={icon} solid={solid}/></button>;
}
// A question in the app's own style, on the dialog of GoreeCloud UI. The safe answer comes first and has the focus.
// Escape and a click beside the box mean no. Closing it before it is removed gives the focus back to where it was.
// choices: more than one way to say yes, as [answer, words, look].
export function Question({title,text,yes,no="Cancel",danger=false,choices,onAnswer}){
 const box=useRef(null),id=useId();
 useLayoutEffect(()=>{const d=box.current;d.showModal();return()=>d.close();},[]);
 return <dialog ref={box} className="gc-dialog question" aria-labelledby={id} aria-describedby={id+"-text"} onCancel={e=>{e.preventDefault();onAnswer(false)}} onClick={e=>{if(e.target===box.current)onAnswer(false)}}>
  <div><h2 id={id}>{title}</h2><p id={id+"-text"}>{text}</p>{choices?<div className="stack">{choices.map(([value,words,look])=><button type="button" key={value} className={look} onClick={()=>onAnswer(value)}>{words}</button>)}<button type="button" className="plain" onClick={()=>onAnswer(false)}>{no}</button></div>:<div className="gc-dialog__actions"><button type="button" onClick={()=>onAnswer(false)}>{no}</button><button type="button" className={danger?"primary negative":"primary"} onClick={()=>onAnswer(true)}>{yes}</button></div>}</div></dialog>;
}
// A button that shows a small panel of controls. Escape, a click outside or a finished choice closes it.
export function Menu({icon,label,disabled,children}){
 const [open,Open]=S(false),root=useRef(null),button=useRef(null),id=useId();
 useEffect(()=>{if(disabled)Open(false);},[disabled]);
 useEffect(()=>{
  if(!open)return;
  const outside=e=>{if(!root.current?.contains(e.target))Open(false);};
  // Heard on the page, because Safari does not move focus to a clicked button.
  const escape=e=>{if(e.key==="Escape"){Open(false);button.current?.focus();}};
  document.addEventListener("keydown",escape);document.addEventListener("pointerdown",outside);document.addEventListener("focusin",outside);
  return()=>{document.removeEventListener("keydown",escape);document.removeEventListener("pointerdown",outside);document.removeEventListener("focusin",outside);};
 },[open]);
 const done=e=>{if(e.target.closest("button")?.type==="button"){Open(false);button.current?.focus();}};
 return <div className="menu" ref={root}>
  <button ref={button} type="button" className="icon-button" aria-label={label} title={label} aria-expanded={open} aria-controls={id} disabled={disabled} onClick={()=>Open(v=>!v)}><Icon name={icon}/></button>
  <div id={id} className="menu-panel" role="group" aria-label={label} hidden={!open} onClick={done} onChange={e=>{if(e.target.type==="file")Open(false);}}>{children}</div>
 </div>;
}
export function Avatar({card,large=false,show=true}){
 const blob=useMemo(()=>card.group||!show?null:displayPhoto(cardPhoto(card.raw,card.photoEdit)),[card.raw,card.photoEdit,card.group,show]);
 const [rendered,setRendered]=S(null),[failed,setFailed]=S(null);
 useEffect(()=>{if(!blob){setRendered(null);return;}const u=URL.createObjectURL(blob);setRendered({blob,url:u});return()=>URL.revokeObjectURL(u);},[blob]);
 return <span aria-hidden="true" className={"avatar tint-"+tint(card)+(large?" avatar-large":"")}>{rendered?.blob===blob&&blob&&failed!==rendered.url?<img src={rendered.url} alt="" onError={()=>setFailed(rendered.url)}/>:card.name?initials(card.name):<Icon name={card.group?"users":"camera"}/>}</span>;
}
