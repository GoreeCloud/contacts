// Authenticated snapshot format, intentionally not connected to browser persistence.
const MAGIC=new Uint8Array([0x47,0x43,0x43,1]),HEADER=32,TAG=16;
export const MAX_BYTES=16*1024*1024,ITERATIONS=600_000;
function validPassword(password){if(typeof password!=="string"||password.length<12||password.length>256)throw Error("Enter a backup passphrase of 12–256 characters.");}
async function key(password,salt){
 validPassword(password);
 const secret=new TextEncoder().encode(password);
 try{
  const base=await crypto.subtle.importKey("raw",secret,"PBKDF2",false,["deriveKey"]);
  return await crypto.subtle.deriveKey({name:"PBKDF2",salt,iterations:ITERATIONS,hash:"SHA-256"},base,{name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
 }finally{secret.fill(0);}
}
export async function seal(data,password){
 if(!(data instanceof Uint8Array)||data.length<1||data.length>MAX_BYTES)throw Error("Unsupported snapshot size.");
 const header=new Uint8Array(HEADER);header.set(MAGIC);header.set(crypto.getRandomValues(new Uint8Array(28)),4);
 const k=await key(password,header.slice(4,20));
 const encrypted=new Uint8Array(await crypto.subtle.encrypt({name:"AES-GCM",iv:header.slice(20),additionalData:header,tagLength:128},k,data));
 const out=new Uint8Array(HEADER+encrypted.length);out.set(header);out.set(encrypted,HEADER);return out;
}
export async function open(envelope,password){
 if(!(envelope instanceof Uint8Array)||envelope.length<HEADER+TAG+1||envelope.length>HEADER+TAG+MAX_BYTES||!MAGIC.every((v,i)=>envelope[i]===v))throw Error("Unsupported snapshot format.");
 const header=envelope.slice(0,HEADER),k=await key(password,header.slice(4,20));
 return new Uint8Array(await crypto.subtle.decrypt({name:"AES-GCM",iv:header.slice(20),additionalData:header,tagLength:128},k,envelope.slice(HEADER)));
}
