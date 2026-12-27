export const normalized = s => String(s??"").normalize("NFKD").replace(/\p{M}/gu,"").toLowerCase().trim();
export function phoneKey(s) {
  const p=String(s).trim().replace(/^tel:/i,"");
  if(!/^\+?[0-9().\s-]+$/.test(p))return "";
  const digits=p.replace(/[^0-9]/g,"");
  return digits.length>=7&&digits.length<=15?digits:"";
}
export function duplicatePaths(cards) {
  const owners=new Map(), duplicates=new Set();
  for(const c of cards) {
    if(c.group||c.archived||c.trashed||!c.href)continue;
    const keys=new Set([...c.email.map(v=>{const e=v.trim().replace(/^mailto:/i,"").toLowerCase();return /^[^\s@]+@[^\s@]+$/.test(e)?"e:"+e:"";}),...c.phone.map(v=>{const p=phoneKey(v);return p?"p:"+p:"";})].filter(Boolean));
    for(const k of keys){const first=owners.get(k);if(first&&first!==c.href){duplicates.add(first);duplicates.add(c.href);}else if(!first)owners.set(k,c.href);}
  }
  return duplicates;
}
export function directory(cards,{query="",scope="all",sort="name",mode="any"}={}) {
  const group=scope.startsWith("g:")?cards.find(c=>c.group&&c.href===scope.slice(2)):null;
  const members=new Set(group?.members??[]);
  const dup=mode==="duplicates"?duplicatePaths(cards):new Set();
  const q=normalized(query), digits=phoneKey(query);
  const results=cards.filter(c=>{
    if(scope==="groups"){if(!c.group)return false;}
    else if(c.group|| (scope==="trash"?!c.trashed:c.trashed||(scope==="archive"?!c.archived:c.archived))|| (scope==="favorites"&&!c.favorite)|| (scope.startsWith("g:")&&!members.has(c.uid)))return false;
    if(scope!=="groups"&&((mode==="phone"&&!c.phone.some(v=>v.trim()))||(mode==="email"&&!c.email.some(v=>v.trim()))||(mode==="duplicates"&&!dup.has(c.href))))return false;
    return !q||[c.name,c.org,c.nickname,c.title,...c.email,...c.phone].some(v=>normalized(v).includes(q))||!!digits&&c.phone.some(v=>phoneKey(v).includes(digits));
  });
  return results.sort(inOrder(sort));
}
export const inOrder=sort=>(a,b)=>{
  const name=normalized(a.name).localeCompare(normalized(b.name))||a.href.localeCompare(b.href);
  if(sort==="reverse")return -name;
  if(sort==="org"){const x=normalized(a.org),y=normalized(b.org);return (x&&y?x.localeCompare(y):x?-1:y?1:0)||name;}
  return name;
};

// Index only the displayed results, without modifying or reordering cards.
export function sectionLabel(name){
 const first=Array.from(normalized(name))[0];
 return first&&/\p{L}/u.test(first)?first.toUpperCase():"#";
}
export function sectionStarts(cards,sort="name"){
 if(sort==="org")return [];
 const starts=new Map();
 cards.forEach((card,index)=>{const label=sectionLabel(card.name);if(!starts.has(label))starts.set(label,index);});
 return [...starts];
}
// The displayed results in titled parts: letters, or organizations when sorted by organization. Order never changes.
export function sections(cards,sort="name"){
 const parts=[];
 cards.forEach((card,index)=>{
  const label=card.group?"":sort==="org"?card.org.trim()||"No organization":sectionLabel(card.name);
  if(parts.at(-1)?.label!==label)parts.push({label,items:[]});
  parts.at(-1).items.push({card,index});
 });
 return parts;
}
