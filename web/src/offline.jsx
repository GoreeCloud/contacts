// What people see of working without a connection: the first start, the first load, the state of syncing, and a contact that was changed twice.
import React,{useState as S,useEffect,useId} from "react";
import {Avatar,Icon,IconButton} from "./ui.jsx";
import {Switch} from "./editor.jsx";
import {SignInForm} from "./dav.jsx";
import {bookOf} from "./book.js";
import {clock,people} from "./state.js";
import {Strip} from "./strip.jsx";

// The card file of the app icon. Closed while there is nobody to show; the cover lifts when the connection is back.
const KNOB=x=><g className="knob"><circle cx={x} cy="88" r="12.5" fill="#FFB938"/><rect x={x-1.8} y="77.5" width="3.6" height="7" rx="1.8" fill="#8A5400"/><circle cx={x} cy="88" r="4.8" fill="#8A5400"/></g>;
function CardFile({open}){
 const id=useId();
 return <svg className={"card-file"+(open?" opens":"")} viewBox="0 0 128 128" aria-hidden="true" focusable="false"><defs><clipPath id={id}><rect x="29" y="50" width="33" height="44" rx="8.5"/></clipPath></defs>
  <g className="cards"><rect x="72" y="9.5" width="18" height="16" rx="5" fill="#35C97A"/><rect x="36" y="17" width="56" height="40" rx="7" fill="#3F9AA6"/><rect x="36" y="16.5" width="20" height="15" rx="5.5" fill="#FF7A59"/><rect x="29.5" y="25" width="69" height="44" rx="8.5" fill="#7CC3CA"/><rect x="77" y="25" width="22" height="16" rx="6" fill="#FFB938"/><rect x="23" y="33.5" width="82" height="50" rx="10" fill="#B9E4E6"/></g>
  <path className="stand" d="M30 90H98L106 112Q107.5 118 101 118H27Q20.5 118 22 112Z"/>
  {open&&<><rect x="18.5" y="39.5" width="91" height="65" rx="15" fill="#00697A"/><rect x="22" y="43" width="84" height="58" rx="12" fill="#fff"/><rect x="29" y="50" width="33" height="44" rx="8.5" fill="#FFD58A"/><g clipPath={"url(#"+id+")"}><g transform="translate(7.25 4.75) scale(.9)"><g className="who"><path d="M24 105V95.5Q24 82.5 42.5 82.5T61 95.5V105Z" fill="#00697A"/><circle cx="42.5" cy="69.2" r="11" fill="#8A4B2B"/><path d="M31.2 70.5Q30.5 56.2 42.8 56.2Q55 56.2 53.8 70.5Q52 64.5 45.5 62.5Q38 66.5 31.2 70.5Z" fill="#2A1610"/></g></g></g><rect x="69" y="54" width="29" height="8.5" rx="4.25" fill="#064D58"/><rect x="69" y="69" width="21" height="6.5" rx="3.25" fill="#9CCFD4"/><rect x="69" y="82.5" width="26" height="6.5" rx="3.25" fill="#9CCFD4"/></>}
  <g className="lid"><path className="lid-front" d="M13 106V62Q13 18 50 18H78Q115 18 115 62V106Z"/><g className="lid-ribs"><path d="M39 27H89M27 36H101M21 45H107M18.5 54H31M97 54H109.5M18 63H31M97 63H110M18 72H31M97 72H110"/></g><rect x="36" y="51" width="56" height="33" rx="8" fill="#B9E4E6"/><rect x="41" y="56" width="18" height="23" rx="5" fill="#fff"/><circle cx="50" cy="64" r="4.2" fill="#00697A"/><path d="M43.5 79Q43.5 70.5 50 70.5T56.5 79Z" fill="#00697A"/><rect x="65" y="60" width="21" height="5" rx="2.5" fill="#064D58"/><rect x="65" y="70" width="14" height="4" rx="2" fill="#7CA9AE"/><rect className="lid-grip" x="52" y="93" width="24" height="5.5" rx="2.75"/></g>
  {KNOB(18)}{KNOB(110)}</svg>;
}
export function ClosedFile({back,canKeep,onHere,onCancel}){
 return <main className="closed-file"><div className="stage"><p className="stage-name">Contacts</p><CardFile open={back}/></div>
  <div className="closed-words" role="status">{back?<><h1>You're back online</h1><p>Going on with signing in…</p></>:<><h1>No connection</h1><p>Signing in needs one. Nobody is on this device yet, so there is nobody to show.</p><p>It goes on by itself as soon as it can.</p><div className="stack">{canKeep&&<button type="button" className="primary" onClick={onHere}>Use without an account</button>}<button type="button" onClick={onCancel}>Back</button></div></>}</div></main>;
}

// The first page. Both ways lead to the same app.
export function Welcome({known,busy,msg,form,keep,canKeep,onKeep,onForm,onLogin,onHere}){
 return <main className="signed-out"><div className="book-page"><header className="welcome"><img className="brand-icon" src="/assets/contacts-icon.svg" alt="" width="112" height="112"/><h1>Contacts</h1><p>Your address book, also without a connection.</p></header>
  <div className="doors">{msg&&<p role="alert" className="notice">{msg}</p>}{busy&&<p role="status">Working…</p>}
  {form?<section aria-labelledby="door-in"><h2 id="door-in">Sign in to GoreeCloud DAV</h2><SignInForm server={known} ask={known===null} busy={busy} onLogin={onLogin}>{canKeep&&<Switch label="Keep my contacts on this device" help="They then open without a connection. Turn this off on a device that is not yours." checked={keep} disabled={busy} onChange={e=>onKeep(e.target.checked)}/>}</SignInForm>
    <p className="quiet">Use a device password that you made for this app in GoreeCloud DAV, not the one of your account. It is never kept, and goes only to {known?<strong>{known.slice(8)}</strong>:"the DAV you name here"}.</p><button type="button" className="quiet-button back" disabled={busy} onClick={()=>onForm(false)}><Icon name="arrow-left"/>Back</button></section>
  :<><section aria-labelledby="door-sync"><h2 id="door-sync">Keep them on all your devices</h2><p>Sign in, and your contacts sync with GoreeCloud DAV.</p><button type="button" className="primary wide" onClick={()=>onForm(true)}><Icon name="key"/>Sign in</button></section>
   <section aria-labelledby="door-here"><h2 id="door-here">Or start right here</h2><p>{canKeep?"No account. They stay on this device only. You can sign in later.":"This browser does not let Contacts keep anything, so here it only works with an account."}</p>{canKeep&&<button type="button" className="tonal wide" onClick={onHere}>Use without an account</button>}</section></>}</div></div>
  <div className="thumb-index" aria-hidden="true">{[..."ABCDEFGH"].map((l,i)=><span key={l} className={"tint-"+[0,1,2,3,4,5,0,1][i]}>{l}</span>)}</div></main>;
}

// The first read from DAV. Outlines tip over one by one, like cards on the wheel. Only this once; later the list is on the device.
const WIDTHS=[[58,38],[44,40],[66,36],[50,39],[61,37],[47,40],[55,38],[63,35]];
export function Leafing({moved,onAgain}){
 const [late,Late]=S(false);
 useEffect(()=>{Late(false);const t=setTimeout(()=>Late(true),12000);return()=>clearTimeout(t);},[moved]);
 return <>{late&&<Strip icon="clock" title="This is taking longer than usual" text="Contacts keeps trying." tone="bad"><button type="button" onClick={onAgain}>Start again</button></Strip>}
  <div className="leafing" aria-hidden="true">{WIDTHS.map(([a,b],i)=><React.Fragment key={i}>{[0,1,3,5].includes(i)&&<i className="letter"/>}<div className={"leaf tint-"+i%6} style={{"--n":i}}><i className="face"/><div><i style={{inlineSize:a+"%"}}/><i style={{inlineSize:b+"%"}}/></div></div></React.Fragment>)}</div></>;
}

export function SyncPage({account,data,state,waiting,hidden,busy,auto,kept,known,canSignIn,running,onHide,onSync,onAuto,onLogin,onOut,onBackup}){
 const count=data.cards.filter(c=>!c.group&&!c.trashed).length,here=account.kind==="here";
 return <>{here?<><Strip icon="smartphone" title="Only on this device" text={people(count)+". If this device is lost, or the browser's data is cleared, they are gone."}><button type="button" disabled={busy||!count} onClick={onBackup}>Back up</button></Strip>
   <section className="sync-in" aria-labelledby="sync-in"><h3 id="sync-in">Keep them on all your devices</h3><p className="quiet">Sign in to GoreeCloud DAV with a device password. What you have here goes to your address book there.</p><SignInForm server={known} ask={known===null} busy={busy} onLogin={onLogin}/></section></>
  :<><Strip {...state} quiet={running}/>
   {canSignIn&&<SignInForm server={account.server} user={account.user} busy={busy} onLogin={onLogin}/>}
   <ul className="rows"><li><img className="mark" src="/assets/mark-dav.svg" alt=""/><div><strong>{account.user}</strong><small>{canSignIn?"Not signed in right now, ":"Signed in to "}{account.server.slice(8)}</small></div></li>
    <li><Icon name="smartphone"/><div><strong>{people(count)+(kept?" on this device":" open right now")}</strong><small>{kept?"They open without a connection":"Nothing is kept here when you close Contacts"}</small></div></li></ul>
   <Switch label="Sync by itself" help="While Contacts is open, and when you come back." checked={auto} disabled={busy} onChange={e=>onAuto(e.target.checked)}/>
   <section className="server" aria-label="Address books"><h3>Address books</h3><ul>{data.books.map(b=>{const n=data.cards.filter(c=>!c.group&&!c.trashed&&bookOf(c)===b.href).length;return <li key={b.href}><Icon name="contacts"/><Switch label={<>{b.name} <small>{people(n)}{!b.writable&&", read only"}</small></>} checked={!hidden.includes(b.href)} onChange={e=>onHide(b.href,!e.target.checked)}/></li>;})}{!data.books.length&&<li className="nothing">No address book here yet. Add one in DAV.</li>}</ul></section>
   {!canSignIn&&<button type="button" className="tonal wide" disabled={busy||running} onClick={onSync}>{running?"Syncing…":"Sync now"}</button>}</>}
  <button type="button" className="wide out" disabled={busy} onClick={onOut}><Icon name={here?"trash":"log-out"}/>{here?"Remove all contacts from this device":"Sign out"}</button></>;
}

// The same detail was changed on two devices. Until this is answered, both versions are kept.
export function WhichOne({card,choice,at,busy,heading,onKeep,onBoth,onCancel}){
 const [take,Take]=S({}),ready=choice.open.every(o=>take[o.id]);
 const also=choice.also;
 return <section className="person which" aria-labelledby="which-name"><header className="cover"><div className="person-bar"><IconButton icon="arrow-left" label="Back" disabled={busy} onClick={onCancel}/><h2 id="which-name" ref={heading} tabIndex={-1}>{card.name}</h2><Avatar card={card}/></div></header>
  <div className="sheet"><h3>{choice.open.length===1?"Which one is right?":"Which ones are right?"}</h3><p className="quiet">This was changed in two places. Both versions are kept until you choose.</p>
  {choice.open.map(o=><fieldset key={o.id}><legend>{o.label}</legend>{[["mine",o.mine,"On this device"+(at?", "+clock(at):""),"smartphone"],["theirs",o.theirs,"From another device","refresh-cw"]].map(([id,value,from,icon])=><label key={id}><Icon name={icon}/><span><strong>{value}</strong><small>{from}</small></span><input type="radio" name={o.id} checked={take[o.id]===id} disabled={busy} onChange={()=>Take(t=>({...t,[o.id]:id}))}/></label>)}</fieldset>)}
  {also.length>0&&<Strip icon="check" title="Already put together" text={also.join(", ")}/>}
  <div className="stack"><button type="button" className="primary" disabled={busy||!ready} onClick={()=>onKeep(take)}>{choice.open.length===1?"Keep this":"Keep these"}</button><button type="button" className="tonal" disabled={busy} onClick={onBoth}>Keep both as two people</button></div></div></section>;
}
