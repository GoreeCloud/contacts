// Standard simple TYPE labels. Complex imported properties are never rewritten.
export const labelOptions=key=>key==="TEL"?["","CELL","HOME","WORK","FAX","PAGER"]:["","HOME","WORK"];
export const typeLabel=type=>({CELL:"Mobile",HOME:"Home",WORK:"Work",FAX:"Fax",PAGER:"Pager"})[type]||"Other";
export function parseLabeled(raw,key,version,unfold,propertyKey,unesc){
 return unfold(raw||"").filter(l=>propertyKey(l)===key).map((line,source)=>{
  const head=line.split(":",1)[0].toUpperCase(),value=unesc(line.slice(line.indexOf(":")+1));
  const pattern=version==="4.0"&&key==="TEL"?/^TEL;VALUE=TEXT(?:;TYPE=([A-Z]+))?$|^TEL;TYPE=([A-Z]+);VALUE=TEXT$/:new RegExp("^"+key+"(?:;TYPE=([A-Z]+))?$");
  const m=pattern.exec(head),type=m?.[1]||m?.[2]||"";
  return {value,type,source,editable:!!m&&labelOptions(key).includes(type)&&!/[\u0000-\u001f\u007f-\u009f]/.test(value)};
 });
}
export function encodeLabeled(raw,key,edits,version,unfold,propertyKey,unesc,esc){
 const original=unfold(raw||"").filter(l=>propertyKey(l)===key),parsed=parseLabeled(raw,key,version,unfold,propertyKey,unesc);
 const sources=edits.map(r=>r.source).filter(i=>i!=null);
 if(new Set(sources).size!==sources.length||sources.some(i=>!Number.isInteger(i)||i<0||i>=original.length)||edits.filter(r=>r.source==null).length>40)throw Error("Invalid contact field reference or too many new fields.");
 const same=(a,b)=>a&&b&&a.source===b.source&&a.value===b.value&&a.type===b.type&&a.editable===b.editable;
 if(parsed.some(p=>!p.editable&&!edits.some(r=>same(p,r))))throw Error("Advanced contact fields must be retained.");
 return edits.flatMap(row=>{
  const prior=parsed[row.source];
  if(same(prior,row))return [original[row.source]];
  if(!row.editable||prior?.editable===false||!labelOptions(key).includes(row.type))throw Error("Unsupported contact field change.");
  const value=row.value.trim();if(!value)return [];
  if(value.length>500||/[\u0000-\u001f\u007f-\u009f]/.test(value)||!["3.0","4.0"].includes(version))throw Error("Invalid contact field value or version.");
  return [key+(version==="4.0"&&key==="TEL"?";VALUE=text":"")+(row.type?";TYPE="+row.type:"")+":"+esc(value)];
 });
}
