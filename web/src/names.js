// Only simple five-component structured names are editable. Never guess name components.
export const emptyName=()=>({family:"",given:"",middle:"",prefix:"",suffix:""});
export function parseName(raw,unfold,key,unesc){
 const lines=unfold(raw||"").filter(l=>key(l)==="N");
 if(!lines.length)return emptyName();
 if(lines.length!==1||!/^N:/i.test(lines[0]))return null;
 const parts=[];let current="",escaped=false;
 for(const ch of lines[0].slice(2)){
  if(escaped){if(!["\\",";",",","n","N"].includes(ch))return null;current+="\\"+ch;escaped=false;}
  else if(ch==="\\")escaped=true;
  else if(ch===";"){parts.push(unesc(current));current="";}
  else if(ch===",")return null;
  else current+=ch;
 }
 if(escaped)return null;parts.push(unesc(current));
 if(parts.length!==5||parts.some(p=>/[\u0000-\u001f\u007f-\u009f]/.test(p)))return null;
 return Object.fromEntries(["family","given","middle","prefix","suffix"].map((k,i)=>[k,parts[i]]));
}
export function displayName(p){return [p.prefix,p.given,p.middle,p.family,p.suffix].map(s=>s.trim()).filter(Boolean).join(" ");}
export function encodeName(raw,p,unfold,key,unesc,esc){
 if(!parseName(raw,unfold,key,unesc))throw Error("Advanced imported structured name must be retained.");
 const parts=["family","given","middle","prefix","suffix"].map(k=>p[k]);
 if(parts.some(v=>typeof v!=="string"||v.length>300||/[\u0000-\u001f\u007f-\u009f]/.test(v)))throw Error("Invalid structured name component.");
 return "N:"+parts.map(v=>esc(v.trim())).join(";");
}
