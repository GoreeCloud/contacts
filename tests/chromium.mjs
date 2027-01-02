// One installed Chromium, driven over its own debugging protocol. Used by the browser tests; no external packages.
import fs from 'node:fs/promises';
import path from 'node:path';
import {spawn} from 'node:child_process';
export const pause=ms=>new Promise(r=>setTimeout(r,ms));
export async function drive(dir){
 const browser=process.env.CHROMIUM_BIN;
 if(!browser)throw Error('Set CHROMIUM_BIN to an installed Chromium executable.');
 const sockets=[];
 const child=spawn(browser,['--headless','--disable-gpu','--disable-background-networking','--no-first-run','--remote-debugging-port=0','--user-data-dir='+path.join(dir,'profile'),'about:blank'],{stdio:['ignore','ignore','pipe']});
 async function stop(){sockets.forEach(s=>s.close());if(child.exitCode===null){child.kill();await new Promise(r=>child.once('exit',r));}}
 try{
 let stderr='';child.stderr.on('data',x=>stderr+=x);
 let port;for(let i=0;i<400;i++){const m=stderr.match(/DevTools listening on ws:\/\/127\.0\.0\.1:(\d+)/);if(m){port=m[1];break;}try{const active=(await fs.readFile(path.join(dir,'profile','DevToolsActivePort'),'utf8')).split(/\r?\n/)[0];if(/^\d+$/.test(active)){port=active;break;}}catch(e){if(e.code!=='ENOENT')throw e;}if(child.exitCode!==null)throw Error('Chromium exited: '+stderr.slice(-500));await pause(100);}
 if(!port)throw Error('Chromium DevTools startup timeout: '+stderr.slice(-1200));
 let pages;for(let i=0;i<100;i++){try{pages=await (await fetch('http://127.0.0.1:'+port+'/json/list',{signal:AbortSignal.timeout(1000)})).json();if(pages.some(x=>x.type==='page'))break;}catch{}await pause(100);}if(!pages?.some(x=>x.type==='page'))throw Error('No DevTools page available.');
 async function attach(address){
 const socket=new WebSocket(address);sockets.push(socket);
 await new Promise((resolve,reject)=>{socket.addEventListener('open',resolve,{once:true});socket.addEventListener('error',reject,{once:true})});
 let next=0;const pending=new Map();
 function cdp(method,params={}){const id=++next;return new Promise((resolve,reject)=>{pending.set(id,{resolve,reject});socket.send(JSON.stringify({id,method,params}));});}
 socket.addEventListener('message',e=>{const m=JSON.parse(e.data);if(m.id){const p=pending.get(m.id);pending.delete(m.id);if(m.error)p.reject(Error(m.error.message));else p.resolve(m.result);}if(m.method==='Page.javascriptDialogOpening')cdp('Page.handleJavaScriptDialog',{accept:true}).catch(()=>{});});
 async function js(expression){const r=await cdp('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;}
 async function wait(expression){for(let i=0;i<100;i++){try{if(await js(expression))return;}catch(e){if(!/Execution context was destroyed|Cannot find context/i.test(e.message))throw e;}await pause(100);}throw Error('Timed out: '+expression+'\nOn the page: '+await js('document.body?.innerText.replace(/\\s+/g," ").slice(0,700)').catch(e=>e.message));}
 // Controls are found the way a person finds them: by accessible name, visible, and inside a menu only after opening it.
 const PAGE='(()=>{const seen=e=>e.checkVisibility({visibilityProperty:true});const name=e=>{if(e.getAttribute("aria-label"))return e.getAttribute("aria-label");const c=e.cloneNode(true);c.querySelectorAll("[aria-hidden=true]").forEach(x=>x.remove());return c.textContent.trim()};'+
  'const pick=all=>{const v=all.find(seen);if(v)return v;const closed=all.map(e=>[e,e.closest(".menu-panel[hidden]")]).find(([e,m])=>m&&seen(m.previousElementSibling)&&getComputedStyle(e).display!=="none");if(closed)closed[1].previousElementSibling.click();return null};'+
  'const button=l=>pick([...document.querySelectorAll("button")].filter(e=>name(e)===l&&!e.disabled));const label=l=>pick([...document.querySelectorAll("label")].filter(e=>e.textContent.trim().startsWith(l)));const exact=l=>pick([...document.querySelectorAll("label")].filter(e=>name(e)===l));';
 const act=async(find,label,then)=>{await wait('/* '+find+': '+label.replace(/\*/g,'')+' */'+PAGE+'return !!'+find+'('+JSON.stringify(label)+')})()');return js(PAGE+'const e='+find+'('+JSON.stringify(label)+');'+then+'return true})()');};
 const click=label=>act('button',label,'e.click();');
 const input=(label,value)=>act('label',label,'const f=e.querySelector("input,textarea");Object.getOwnPropertyDescriptor(Object.getPrototypeOf(f),"value").set.call(f,'+JSON.stringify(value)+');f.dispatchEvent(new Event("input",{bubbles:true}));');
 const select=(label,value)=>act('label',label,'const f=e.querySelector("select");const o=[...f.options].find(o=>o.value==='+JSON.stringify(value)+'||o.textContent==='+JSON.stringify(value)+');if(!o)throw Error("Missing option");f.value=o.value;f.dispatchEvent(new Event("change",{bubbles:true}));');
 const view=async(text='')=>{await wait('[...document.querySelectorAll(".entry")].some(e=>!e.disabled&&e.textContent.includes('+JSON.stringify(text)+'))');await js('[...document.querySelectorAll(".entry")].find(e=>e.textContent.includes('+JSON.stringify(text)+')).click()');};
 // A row opens the read-only person or group first; editing is a second, explicit step.
 const edit=async text=>{await view(text);await wait('!!document.querySelector(".person")');await click('Edit');await wait('!!document.querySelector("form.editor")');};
 // The app asks in its own box. answers(true|false) presses the matching button from then on; answers(null) leaves the box open.
 const ASKED='document.querySelectorAll("dialog.question").length';
 const answers=v=>js('(()=>{window.reply='+v+';if(window.replies)return true;window.replies=[];new MutationObserver(()=>{const d=document.querySelector("dialog.question[open]");if(!d||window.reply===null||d.dataset.done)return;d.dataset.done=1;const b=[...d.querySelectorAll("button")];replies.push(d.querySelector("h2").textContent);setTimeout(()=>b[window.reply?1:0].click(),30)}).observe(document,{subtree:true,childList:true,attributes:true});return true})()');
 const has=s=>'!!document.body&&document.body.innerText.includes('+JSON.stringify(s)+')';
 return {cdp,js,wait,act,click,input,select,view,edit,answers,has,stop,PAGE,ASKED,tab};
 }
 // A second tab of the same browser, with the same storage.
 const tab=async()=>attach((await (await fetch('http://127.0.0.1:'+port+'/json/new?about:blank',{method:'PUT'})).json()).webSocketDebuggerUrl);
 return await attach(pages.find(x=>x.type==='page').webSocketDebuggerUrl);
 }catch(e){await stop();throw e;}
}
