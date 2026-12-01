import {verifyTransfer} from "./transfer.js";
export const MANAGE_LIMIT=25;
export const manageActions=[["favorite","Add to favorites"],["unfavorite","Remove from favorites"],["archive","Archive contacts"]];
export function managePlan(selected,fresh,action){
 if(!manageActions.some(([id])=>id===action)||selected.length<1||selected.length>MANAGE_LIMIT||new Set(selected.map(c=>c.href)).size!==selected.length)throw Error("Unsupported bulk selection.");
 return selected.map(saved=>{
   const old=verifyTransfer(saved,fresh);
   const field=action==="archive"?"archived":"favorite",value=action!=="unfavorite";
   return {old,next:{...old,[field]:value},changed:!!old[field]!==value};
 });
}
export async function executeManage(plan,write){
 const pending=plan.filter(c=>c.changed),skipped=plan.length-pending.length;
 let changed=0;
 for(const item of pending){try{await write(item);}catch{return {changed,skipped,unconfirmed:1,notAttempted:pending.length-changed-1};}changed++;}
 return {changed,skipped,unconfirmed:0,notAttempted:0};
}
export const manageSummary=r=>r.changed+" confirmed changed, "+r.skipped+" already set, "+r.unconfirmed+" unconfirmed, "+r.notAttempted+" not attempted.";
