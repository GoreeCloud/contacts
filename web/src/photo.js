// Validate the bounded embedded PHOTO representation without loading any URL.
export const PHOTO_LIMIT=96*1024;
export function embeddedPhoto(line){
 if(line.length>Math.ceil(PHOTO_LIMIT/3)*4+100)return null;
 const colon=line.indexOf(":");if(colon<0)return null;
 const prefix=line.slice(0,colon).toUpperCase(),value=line.slice(colon+1);
 let mime,base64;
 if(["PHOTO;ENCODING=B;TYPE=JPEG","PHOTO;TYPE=JPEG;ENCODING=B"].includes(prefix)){mime="image/jpeg";base64=value;}
 else if(["PHOTO;ENCODING=B;TYPE=PNG","PHOTO;TYPE=PNG;ENCODING=B"].includes(prefix)){mime="image/png";base64=value;}
 else if(["PHOTO","PHOTO;VALUE=URI"].includes(prefix)){
  const match=/^data:(image\/(?:jpeg|png));base64,(.*)$/.exec(value);if(!match)return null;
  [,mime,base64]=match;
 }else return null;
 if(base64.length<4||base64.length>Math.ceil(PHOTO_LIMIT/3)*4||base64.length%4!==0||!/^[A-Za-z0-9+/]+={0,2}$/.test(base64))return null;
 let b;try{b=atob(base64);}catch{return null;}
 if(b.length>PHOTO_LIMIT)return null;
 const signature=mime==="image/jpeg"?[255,216,255]:[137,80,78,71,13,10,26,10];
 if(b.length<Math.max(4,signature.length)||!signature.every((v,i)=>b.charCodeAt(i)===v))return null;
 return {mime,base64};
}
export function photoEncodingAllowed(line){
 return !/;(?:CHARSET|ENCODING)=/i.test(line.split(":",1)[0])||!!embeddedPhoto(line);
}

// Read dimensions before handing untrusted image bytes to a decoder.
// Restrict the web picker to JPEG and PNG (no SVG, remote URLs or animation).
export function imageDimensions(bytes){
 const b=bytes, view=new DataView(b.buffer,b.byteOffset,b.byteLength);
 if(b.length>=33&&[137,80,78,71,13,10,26,10].every((v,i)=>b[i]===v)){
  if(view.getUint32(8)!==13||view.getUint32(12)!==0x49484452)return null;
  return {mime:"image/png",width:view.getUint32(16),height:view.getUint32(20)};
 }
 if(b.length<4||b[0]!==255||b[1]!==216||b[2]!==255)return null;
 for(let i=2;i<b.length;){
  if(b[i++]!==255)return null;
  while(i<b.length&&b[i]===255)i++;
  if(i>=b.length)return null;
  const marker=b[i++];
  if(marker===0xd9||marker===0xda||marker===0)return null;
  if(marker===1||(marker>=0xd0&&marker<=0xd7))continue;
  if(i+2>b.length)return null;
  const n=view.getUint16(i);
  if(n<2||i+n>b.length)return null;
  if([0xc0,0xc1,0xc2].includes(marker)){
   if(n<8)return null;
   return {mime:"image/jpeg",width:view.getUint16(i+5),height:view.getUint16(i+3)};
  }
  i+=n;
 }
 return null;
}
function within(d,side,pixels){return d&&d.width>0&&d.height>0&&d.width<=side&&d.height<=side&&d.width*d.height<=pixels;}
export function photoBytes(photo){return Uint8Array.from(atob(photo.base64),ch=>ch.charCodeAt(0));}
export function displayPhoto(photo){
 if(!photo)return null;
 const bytes=photoBytes(photo),d=imageDimensions(bytes);
 return within(d,2048,4_000_000)&&d.mime===photo.mime?new Blob([bytes],{type:d.mime}):null;
}
export function cardPhoto(raw,edit){
 if(edit!==undefined&&edit!==null)return edit?embeddedPhoto("PHOTO;ENCODING=b;TYPE=JPEG:"+edit):null;
 const lines=(raw||"").replace(/\r?\n[ \t]/g,"").split(/\r?\n/).filter(l=>l.split(":",1)[0].split(";",1)[0].split(".").pop().toUpperCase()==="PHOTO");
 return lines.length===1?embeddedPhoto(lines[0]):null;
}
export function photoChange(edit,version){
 if(edit===undefined||edit===null)return {changed:false,line:null};
 if(edit==="")return {changed:true,line:null};
 if(version!=="3.0")throw Error("Unsupported photo replacement in vCard 4.0 on this server.");
 const line="PHOTO;ENCODING=b;TYPE=JPEG:"+edit;
 if(!displayPhoto(embeddedPhoto(line)))throw Error("Unsupported contact photo.");
 return {changed:true,line};
}
export async function selectPhoto(file){
 if(!file.size||file.size>12*1024*1024)throw Error("Unsupported photo size (12 MiB maximum).");
 const bytes=new Uint8Array(await file.arrayBuffer()),d=imageDimensions(bytes);
 if(!within(d,8192,32_000_000))throw Error("Unsupported photo dimensions or format. Choose JPEG or PNG.");
 const bitmap=await createImageBitmap(new Blob([bytes],{type:d.mime}),{imageOrientation:"from-image"});
 try{
  if(!within({width:bitmap.width,height:bitmap.height},8192,32_000_000))throw Error("Unsupported photo dimensions.");
  const scale=Math.min(1,384/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement("canvas");
  canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
  try{
   const ctx=canvas.getContext("2d");if(!ctx)throw Error("Photo decoding unavailable.");
   ctx.fillStyle="#fff";ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
   for(const quality of [.85,.72,.58,.42,.28]){
    const blob=await new Promise(resolve=>canvas.toBlob(resolve,"image/jpeg",quality));
    if(blob?.type==="image/jpeg"&&blob.size<=PHOTO_LIMIT){
     const b=new Uint8Array(await blob.arrayBuffer());
     return btoa(Array.from(b,ch=>String.fromCharCode(ch)).join(""));
    }
   }
   throw Error("Unsupported photo: could not fit the size limit.");
  }finally{canvas.width=canvas.height=1;}
 }finally{bitmap.close();bytes.fill(0);}
}
