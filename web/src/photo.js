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
