export const unfold = s => s.replace(/\r?\n[ \t]/g,"").split(/\r?\n/).filter(Boolean);
export const esc = s => String(s).replace(/\\/g,"\\\\").replace(/\r\n|\r|\n/g,"\\n").replace(/;/g,"\\;").replace(/,/g,"\\,");
export const unesc = s => s.replace(/\\([nN,;\\])/g,(_,v)=>v.toLowerCase()==="n"?"\n":v);
export const key = line => line.split(":",1)[0].split(";",1)[0].split(".").pop().toUpperCase();
export const values = (raw,k) => unfold(raw).filter(l=>key(l)===k).map(l=>unesc(l.slice(l.indexOf(":")+1)));
export function parse(raw) {
  const v=k=>values(raw,k);
  return {raw,uid:v("UID")[0]||"",name:v("FN")[0]||"(Unnamed)",email:v("EMAIL"),phone:v("TEL"),org:v("ORG")[0]||"",note:v("NOTE")[0]||"",group:v("X-ADDRESSBOOKSERVER-KIND")[0]==="group"||v("KIND")[0]==="group",members:[...v("X-ADDRESSBOOKSERVER-MEMBER"),...v("MEMBER")].map(s=>s.replace(/^urn:uuid:/i,""))};
}
function fold(line) {let result="",n=0;for(const ch of line){const b=new TextEncoder().encode(ch).length;if(n+b>75){result+="\r\n ";n=1;}result+=ch;n+=b;}return result;}
export function makeCard(data, old) {
  const name=data.name.trim();if(!name||name.length>300)throw Error("Enter a name (up to 300 characters).");
  const uid=old?.uid||crypto.randomUUID();
  if(old && !old.uid)throw Error("Cannot safely edit a card without UID.");
  const changed=new Set(data.group?["FN","X-ADDRESSBOOKSERVER-MEMBER","MEMBER"]:["FN",...["email","phone","org","note"].filter(k=>!old||JSON.stringify(data[k])!==JSON.stringify(old[k])).map(k=>({email:"EMAIL",phone:"TEL",org:"ORG",note:"NOTE"})[k])]);
  if(!old)changed.add("N");
  const lines=old?unfold(old.raw).filter(l=>key(l)!=="END"&&!changed.has(key(l))):["BEGIN:VCARD","VERSION:3.0","UID:"+esc(uid)];
  if(!lines.some(l=>key(l)==="BEGIN")||!lines.some(l=>key(l)==="VERSION"))throw Error("Unsupported card.");
  lines.push("FN:"+esc(name));if(!old)lines.push("N:"+esc(name)+";;;;");
  if(data.group){if(!old)lines.push("X-ADDRESSBOOKSERVER-KIND:group");const k=old&&values(old.raw,"KIND")[0]==="group"?"MEMBER":"X-ADDRESSBOOKSERVER-MEMBER";for(const member of new Set(data.members||[])){if(!/^[A-Za-z0-9._@+-]{1,200}$/.test(member))throw Error("Unsupported member UID.");lines.push(k+":urn:uuid:"+member);}}
  else for(const [field,k] of Object.entries({email:"EMAIL",phone:"TEL",org:"ORG",note:"NOTE"})){if(!changed.has(k))continue;for(const v of Array.isArray(data[field])?data[field]:[data[field]])if(v?.trim())lines.push(k+":"+esc(v.trim()));}
  return [...lines,"END:VCARD"].map(fold).join("\r\n")+"\r\n";
}
