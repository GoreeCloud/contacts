import fs from "node:fs";
import path from "node:path";
import {createHash} from "node:crypto";
// Writes sw.js after the build, with the list of all files and a version made of what is in them.
const offline={name:"contacts-offline",apply:"build",writeBundle(){
 const dist=path.resolve(import.meta.dirname,"dist"),files=fs.readdirSync(dist,{recursive:true}).map(f=>f.split(path.sep).join("/")).filter(f=>f!=="sw.js"&&fs.statSync(path.join(dist,f)).isFile()).sort(),hash=createHash("sha256");
 const text=fs.readFileSync(path.resolve(import.meta.dirname,"sw.js"),"utf8");
 for(const f of files)hash.update(f+"\0").update(fs.readFileSync(path.join(dist,f)));hash.update(text);
 fs.writeFileSync(path.join(dist,"sw.js"),text.replace("__VERSION__",hash.digest("hex").slice(0,16)).replace("__FILES__",JSON.stringify(files.map(f=>f==="index.html"?"/":"/"+f))));
}};
export default {plugins:[offline]};
