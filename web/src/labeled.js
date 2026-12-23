// Standard simple TYPE labels. Complex imported properties are never rewritten.
export const labelOptions=key=>key==="TEL"?["","CELL","HOME","WORK","FAX","PAGER"]:["","HOME","WORK"];
// One number and one address can be the preferred one. Choosing it takes that from the others, except fields that are kept as they came.
export const prefer=(rows,i,on)=>rows.map((r,j)=>j===i?{...r,preferred:on}:on&&r.preferred&&r.editable?{...r,preferred:false}:r);
export const typeLabel=type=>({CELL:"Mobile",HOME:"Home",WORK:"Work",FAX:"Fax",PAGER:"Pager"})[type]||"Other";
export function parseLabeled(raw,key,version,unfold,propertyKey,unesc){
 return unfold(raw||"").filter(l=>propertyKey(l)===key).map((line,source)=>{
  const head=line.split(":",1)[0].toUpperCase(),value=unesc(line.slice(line.indexOf(":")+1));
  const [base,...params]=head.split(";"),types=params.filter(p=>p.startsWith("TYPE=")),tokens=types.length===1?types[0].slice(5).split(","):[];
  const ordinary=tokens.filter(t=>t!=="PREF"),type=ordinary.length===1?ordinary[0]:"",preferred=version==="4.0"?params.includes("PREF=1"):tokens.includes("PREF");
  const allowed=base===key&&types.length<=1&&new Set(tokens).size===tokens.length&&tokens.every(t=>t==="PREF"&&version==="3.0"||t!==""&&labelOptions(key).includes(t))&&ordinary.length<=1&&new Set(params).size===params.length&&params.every(p=>p.startsWith("TYPE=")||version==="4.0"&&p==="PREF=1"||version==="4.0"&&key==="TEL"&&p==="VALUE=TEXT")&&(version!=="4.0"||key!=="TEL"||params.includes("VALUE=TEXT"));
  return {value,type,source,editable:allowed&&!/[\u0000-\u001f\u007f-\u009f]/.test(value),preferred};

 });
}
export function encodeLabeled(raw,key,edits,version,unfold,propertyKey,unesc,esc){
 const original=unfold(raw||"").filter(l=>propertyKey(l)===key),parsed=parseLabeled(raw,key,version,unfold,propertyKey,unesc);
 const sources=edits.map(r=>r.source).filter(i=>i!=null);
 if(new Set(sources).size!==sources.length||sources.some(i=>!Number.isInteger(i)||i<0||i>=original.length)||edits.filter(r=>r.source==null).length>40)throw Error("Invalid contact field reference or too many new fields.");
 const same=(a,b)=>a&&b&&a.source===b.source&&a.value===b.value&&a.type===b.type&&a.editable===b.editable&&!!a.preferred===!!b.preferred;
 if(parsed.some(p=>!p.editable&&!edits.some(r=>same(p,r))))throw Error("Advanced contact fields must be retained.");
 return edits.flatMap(row=>{
  const prior=parsed[row.source];
  if(same(prior,row))return [original[row.source]];
  if(!row.editable||prior?.editable===false||!labelOptions(key).includes(row.type))throw Error("Unsupported contact field change.");
  const value=row.value.trim();if(!value)return [];
  if(value.length>500||/[\u0000-\u001f\u007f-\u009f]/.test(value)||!["3.0","4.0"].includes(version))throw Error("Invalid contact field value or version.");
  const types=[row.type,row.preferred&&version==="3.0"?"PREF":""].filter(Boolean);
  return [key+(version==="4.0"&&key==="TEL"?";VALUE=text":"")+(types.length?";TYPE="+types.join(","):"")+(row.preferred&&version==="4.0"?";PREF=1":"")+":"+esc(value)];
 });
}
