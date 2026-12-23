// Session-only metadata; no contact content, persistence, or credentials.
export const initialRead=()=>({book:"",phase:"idle",lastSuccess:null});
export function startRead(previous,book){
 return book?{book,phase:"reading",lastSuccess:previous.book===book?previous.lastSuccess:null}:initialRead();
}
export function finishRead(previous,now){
 return previous.phase==="reading"?{...previous,phase:"ready",lastSuccess:now}:previous;
}
export function failRead(previous){
 return previous.phase==="reading"?{...previous,phase:"failed"}:previous;
}
export function readLabel(status){
 const stamp=status.lastSuccess===null?null:new Date(status.lastSuccess).toLocaleString([],{dateStyle:"medium",timeStyle:"short"});
 switch(status.phase){
 case "reading":return "Reading address book…";
 case "ready":return "Last updated: "+stamp;
 case "failed":return "Couldn't update · "+(stamp?"last updated: "+stamp:"not loaded yet");
 default:return "No address book selected";
 }
}
// The same fact in a few words, for the line under the title.
export function shortRead(status){
 switch(status.phase){
 case "reading":return "Updating…";
 case "ready":return "Updated "+new Date(status.lastSuccess).toLocaleTimeString([],{hour:"numeric",minute:"2-digit"});
 case "failed":return "Not up to date";
 default:return "";
 }
}

export const AUTO_INTERVAL_MS=60_000;
export function autoDue(status,now){
 return status.phase==="ready"&&status.lastSuccess!==null&&now>=status.lastSuccess&&now-status.lastSuccess>=AUTO_INTERVAL_MS;
}
