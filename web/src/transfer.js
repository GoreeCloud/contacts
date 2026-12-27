import {labeledRows} from "./cards.js";
import {phoneKey} from "./directory.js";
export const eligible=c=>!!c&&!c.group&&!c.trashed&&!c.archived&&!!c.uid&&!!c.href;
export function transferPlan(source,target=null){
 if(!eligible(source)||target&&(!eligible(target)||source.href===target.href&&source.place===target.place||source.uid===target.uid))throw Error("Unsupported contact transfer.");
 let skipped=0;
 function additions(k){
  const identity=s=>k==="TEL"?(phoneKey(s)||s.trim()):s.trim().toLowerCase();
  const seen=new Set((target?labeledRows(target,k):[]).map(r=>identity(r.value)));
  const result=[];
  for(const r of labeledRows(source,k)){
   if(!r.editable||!r.value.trim()||r.value.length>500||seen.has(identity(r.value))){skipped++;continue;}
   seen.add(identity(r.value));result.push({...r,source:null,preferred:!target&&r.preferred});
  }
  if(result.length>40)throw Error("Unsupported transfer size.");
  return result;
 }
 const phones=additions("TEL"),emails=additions("EMAIL");
 return {data:{...(target||{name:source.name,org:source.org}),phoneEdits:[...(target?labeledRows(target,"TEL"):[]),...phones],emailEdits:[...(target?labeledRows(target,"EMAIL"):[]),...emails]},phones,emails,skipped};
}
export function verifyTransfer(saved,latest){
 const matches=latest.filter(c=>c.href===saved.href&&c.uid===saved.uid&&c.etag===saved.etag);
 if(matches.length!==1||!eligible(matches[0])||!saved.etag)throw Error("Contact changed elsewhere. Refresh before editing.");
 return matches[0];
}

export function verifyDestination(destination,latest){
 if(!destination||latest.filter(b=>b.href===destination).length!==1)throw Error("Unsupported destination. Refresh address books.");
 return destination;
}
