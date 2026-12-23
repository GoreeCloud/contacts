// Addresses of address books and contacts on the server. Other apps name files freely: with spaces, "@", accents.
// Each name is decoded once, checked, and written again in one single form, so two spellings of one contact are equal.
// The gateway (server/serve.py) and Android (DavAddress.kt) follow the same rule; address-vectors.txt tests all three.
const encoder=new TextEncoder();
export function safeName(raw){
 let name;try{name=decodeURIComponent(raw);}catch{return null;}
 // No empty name, no way up or into another folder, no control characters, and nothing that a second decoding would change.
 if(!name||name==="."||name===".."||/[\/\\\u0000-\u001f\u007f-\u009f]/.test(name)||/%[0-9a-f]{2}/i.test(name)||encoder.encode(name).length>255)return null;
 try{return encodeURIComponent(name).replace(/[!'()*]/g,c=>"%"+c.charCodeAt(0).toString(16).toUpperCase());}catch{return null;}
}
// Works on the text itself. The browser's address parser would quietly resolve dots and drop characters.
export function safePath(href,origin,root){
 const refuse=()=>{throw Error("The server listed an address this app can't use safely. Nothing was loaded or changed.");};
 if(typeof href!=="string")refuse();
 let path=href.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g,"");if(path.startsWith(origin+"/"))path=path.slice(origin.length);
 if(!path.startsWith(root)||/[?#]/.test(path))refuse();
 const parts=path.slice(root.length).split("/");
 if(parts.length===1&&parts[0]==="")return root;
 if(parts.length!==2)refuse();
 const [book,item]=parts.map((p,i)=>i===1&&p===""?"":safeName(p));
 if(book===null||item===null)refuse();
 return root+book+"/"+item;
}
// A book without a display name is shown by its readable address.
export const readableName=href=>decodeURIComponent(href.replace(/\/$/,"").split("/").at(-1));
