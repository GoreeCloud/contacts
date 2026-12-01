// Conservative structured vCard editing: preserve unsupported/grouped lines unchanged.
export const addressLabels=["PO box","Extended address","Street","City / locality","State / region","Postal code","Country"];
export const addressTypes=["","home","work"];
export const relationTypes=["parent","child","sibling","spouse","kin","friend","co-worker","emergency","contact"];
const simpleAddress=/^ADR(?:;TYPE=(HOME|WORK))?$/i;
const simpleRelated=/^(?:RELATED;TYPE=([a-z-]+);VALUE=text|RELATED;VALUE=text;TYPE=([a-z-]+)|X-GOREECLOUD-RELATED;TYPE=([a-z-]+))$/i;
const esc=s=>String(s).replace(/\\/g,"\\\\").replace(/\r\n|\r|\n/g,"\\n").replace(/;/g,"\\;").replace(/,/g,"\\,");
function split(value){
 const result=[];let part="";
 for(let i=0;i<value.length;i++){const c=value[i];if(c==="\\"){const n=value[++i];if(!n||!/[nN,;\\]/.test(n))return null;part+=/[nN]/.test(n)?"\n":n;}else if(c===";"){result.push(part);part="";}else if(c===",")return null;else part+=c;}
 result.push(part);return result;
}
const lines=raw=>raw.replace(/\r?\n[ \t]/g,"").split(/\r?\n/).filter(Boolean);
const property=l=>l.split(":",1)[0].split(";",1)[0].split(".").pop().toUpperCase();
export function parseDetails(raw){
 const addresses=[],relationships=[];let unsupportedAddresses=0,unsupportedRelationships=0;
 for(const line of lines(raw)){
   const k=property(line);if(!["ADR","RELATED","X-GOREECLOUD-RELATED"].includes(k))continue;
   const at=line.indexOf(":");if(at<0){if(k==="ADR")unsupportedAddresses++;else unsupportedRelationships++;continue;}const prefix=line.slice(0,at), value=line.slice(at+1);
   if(k==="ADR"){const m=prefix.match(simpleAddress),parts=split(value);if(m&&parts?.length===7)addresses.push({type:(m[1]||"").toLowerCase(),parts,source:line});else unsupportedAddresses++;}
   else{const m=prefix.match(simpleRelated),type=(m?.[1]||m?.[2]||m?.[3]||"").toLowerCase(),parts=split(value);if(relationTypes.includes(type)&&parts?.length===1)relationships.push({type,name:parts[0],source:line});else unsupportedRelationships++;}
 }
 return {addresses,relationships,unsupportedAddresses,unsupportedRelationships};
}
export const newAddress=()=>({type:"",parts:Array(7).fill(""),source:null});
export const newRelationship=()=>({type:"contact",name:"",source:null});
function validate(s,max){if(typeof s!=="string"||s.length>max||/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/u.test(s))throw Error("Enter valid contact details within the field limits.");return s.trim();}
export function detailChanges(data,raw,version){
 const old=parseDetails(raw||""),remove=new Map(),add=[];
 for(const field of ["addresses","relationships"]){
   const previous=old[field],next=data[field]??previous;if(next.length>40&&next.length>previous.length)throw Error("Enter no more than 40 addresses or relationships.");
   const available=[...previous];
   for(const item of next){
     let prior;
     if(item.source!=null){const i=available.findIndex(x=>x.source===item.source);if(i<0)throw Error("Unsupported contact detail source.");prior=available.splice(i,1)[0];if(JSON.stringify(prior)===JSON.stringify(item))continue;remove.set(prior.source,(remove.get(prior.source)||0)+1);}
     if(field==="addresses"){
       if(!addressTypes.includes(item.type)||!Array.isArray(item.parts)||item.parts.length!==7)throw Error("Unsupported address format.");
       const parts=item.parts.map(v=>validate(v,500));if(!parts.some(Boolean))throw Error("Enter at least one address field, or remove the empty address.");
       add.push("ADR"+(item.type?";TYPE="+item.type.toUpperCase():"")+":"+parts.map(esc).join(";"));
     }else{
       if(!relationTypes.includes(item.type))throw Error("Unsupported relationship type.");
       const name=validate(item.name,300);if(!name)throw Error("Enter a relationship name.");
       add.push((version==="4.0"?"RELATED;TYPE="+item.type+";VALUE=text":"X-GOREECLOUD-RELATED;TYPE="+item.type)+":"+esc(name));
     }
   }
   for(const item of available)remove.set(item.source,(remove.get(item.source)||0)+1);
 }
 return {remove,add};
}
export function keepDetail(line,remove){const n=remove.get(line)||0;if(!n)return true;remove.set(line,n-1);return false;}
