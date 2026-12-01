import {unfold,key,values} from "./cards.js";
import {eligible,verifyTransfer} from "./transfer.js";
import {MANAGE_LIMIT} from "./bulk-manage.js";
const uid=/^[A-Za-z0-9._@+-]{1,200}$/;
export function eligibleGroup(g){
 if(!g?.group||g.archived||g.trashed||!uid.test(g.uid||"")||!g.href||!g.etag)return false;
 const kinds=values(g.raw,"KIND"),legacy=values(g.raw,"X-ADDRESSBOOKSERVER-KIND");
 const k=kinds.length===1&&kinds[0]==="group"&&!legacy.length?"MEMBER":legacy.length===1&&legacy[0]==="group"&&!kinds.length?"X-ADDRESSBOOKSERVER-MEMBER":null;
 if(!k)return false;
 const lines=unfold(g.raw).filter(l=>["MEMBER","X-ADDRESSBOOKSERVER-MEMBER"].includes(key(l)));
 const prefix=k+":urn:uuid:";
 return lines.every(l=>l.startsWith(prefix)&&uid.test(l.slice(prefix.length)))&&JSON.stringify(lines.map(l=>l.slice(prefix.length)))===JSON.stringify(g.members)&&new Set(g.members).size===g.members.length;
}
export const groupActions=(cards,groups)=>cards.some(eligible)&&groups.some(eligibleGroup)?[["group-add","Add to group"],["group-remove","Remove from group"]]:[];
export function groupPlan(selected,saved,fresh,action){
 if(!["group-add","group-remove"].includes(action)||selected.length<1||selected.length>MANAGE_LIMIT||new Set(selected.map(c=>c.href)).size!==selected.length||new Set(selected.map(c=>c.uid)).size!==selected.length)throw Error("Unsupported group selection.");
 const matches=fresh.filter(c=>c.href===saved?.href&&c.uid===saved.uid&&c.etag===saved.etag),old=matches[0];
 if(matches.length!==1||!eligibleGroup(saved)||!eligibleGroup(old))throw Error("Contact changed elsewhere. Refresh before editing.");
 const ids=selected.map(s=>{const c=verifyTransfer(s,fresh);if(!uid.test(c.uid)||fresh.filter(x=>x.uid===c.uid).length!==1)throw Error("Unsupported or ambiguous member UID.");return c.uid;});
 const members=action==="group-add"?[...new Set([...old.members,...ids])]:old.members.filter(m=>!ids.includes(m));
 return {old,next:{...old,members},changed:JSON.stringify(members)!==JSON.stringify(old.members)};
}
