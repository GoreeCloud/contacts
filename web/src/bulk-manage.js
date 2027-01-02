import {outcome} from "./bulk.js";
export const MANAGE_LIMIT=25;
export const manageActions=[["favorite","Add to favorites"],["unfavorite","Remove from favorites"],["archive","Archive contacts"],["unarchive","Restore archived contacts"],["restore","Restore from Trash"]];
export function manageEligible(c,action){return !!c&&!c.group&&!!c.uid&&!!c.href&&(action==="restore"?!!c.trashed:action==="unarchive"?!!c.archived&&!c.trashed:!c.archived&&!c.trashed&&["favorite","unfavorite","archive"].includes(action));}
export const availableActions=cards=>manageActions.filter(([id])=>cards.some(c=>manageEligible(c,id)));
export function managePlan(selected,fresh,action){
 if(!manageActions.some(([id])=>id===action)||selected.length<1||selected.length>MANAGE_LIMIT||new Set(selected.map(c=>c.href)).size!==selected.length)throw Error("Unsupported bulk selection.");
 return selected.map(saved=>{
   const matches=fresh.filter(c=>c.href===saved.href&&c.uid===saved.uid&&c.etag===saved.etag);
   const old=matches[0];
   if(matches.length!==1||!saved.etag||!manageEligible(saved,action)||!manageEligible(old,action))throw Error("Contact changed elsewhere. Refresh before editing.");
   const field=action==="restore"?"trashed":["archive","unarchive"].includes(action)?"archived":"favorite",value=["archive","favorite"].includes(action);
   return {old,next:{...old,[field]:value},changed:!!old[field]!==value};
 });
}
export const manageSummary=r=>outcome(r.changed+" changed",r.skipped&&r.skipped+" already set");
