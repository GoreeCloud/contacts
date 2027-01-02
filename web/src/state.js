// What Contacts says about syncing. One place for the words, so the list, a person and the settings never say different things. No DOM.
// phase: idle, running, offline (no connection), silent (DAV does not answer), signin (the password is needed again), trouble (DAV said something odd)
import {NotAnswering,SignedOut} from "./dav.js";
export const WAITS=[15,30,60,120,300];
export const phaseOf=(e,online)=>e instanceof SignedOut?"signin":e instanceof NotAnswering?!online||e.lost?"offline":"silent":"trouble";
export const held=phase=>["offline","silent","signin","trouble"].includes(phase);
export const people=n=>n===1?"1 person":n+" people";
const changes=n=>n===1?"1 change":n+" changes";
export const clock=(t,now=Date.now())=>{const d=new Date(t),o={hour:"numeric",minute:"2-digit"};return d.toDateString()===new Date(now).toDateString()?d.toLocaleTimeString([],o):d.toLocaleString([],{day:"numeric",month:"short",...o});};
// open: how many contacts a person has to look at first, because they were changed twice or DAV did not take them.
// {icon, title, text, tone}: tone "fine" is nothing that anybody has to look at.
export function stateOf({phase,problem,waiting,open=0,last,auto=true}){
 const all=waiting?changes(waiting):"";
 switch(phase){
 case "offline":return {icon:"cloud-off",title:"Offline",text:all?all+" will be sent later.":"Everything here still works."};
 case "silent":return {icon:"refresh-cw",title:"DAV isn't answering",text:(all?all+(waiting===1?" waits":" wait")+" here. ":"")+"Contacts keeps trying."};
 case "signin":return {icon:"key",title:"Sign in to sync again",text:all?all+(waiting===1?" waits":" wait")+" here.":"Changes stay on this device until then.",act:true};
 case "trouble":return {icon:"triangle-alert",title:"Syncing stopped",text:problem,tone:"bad"};
 case "running":return {icon:"refresh-cw",title:last?"Syncing…":"Getting your contacts",text:last?"Last in step with DAV "+clock(last):"",tone:"fine"};
 default:if(waiting&&!auto)return {icon:"arrow-up",title:all+(waiting===1?" waits":" wait")+" here",text:"Contacts does not sync by itself. Choose Sync now.",tone:""};
 return waiting?{icon:"arrow-up",title:"Sending "+all,text:"",tone:"fine"}:last?{icon:"check",title:open?"Everything else is the same in DAV":"Everything is the same in DAV",text:"Last checked "+clock(last),tone:"fine"}:{icon:"refresh-cw",title:"Not checked yet",text:"",tone:"fine"};
 }
}
// The same about one person, for the top of their page.
export function personState(card,phase){
 if(card.refused)return {icon:"triangle-alert",title:"DAV did not take this",text:card.refused+" It is saved on this device.",tone:"bad"};
 if(!card.waiting||!held(phase))return null;
 return {icon:"arrow-up",title:"Saved on this device",text:phase==="offline"?"Sent to DAV when you are back online.":phase==="silent"?"Sent to DAV as soon as it answers.":phase==="signin"?"Sent to DAV when you have signed in again.":"Sent to DAV when syncing works again."};
}
