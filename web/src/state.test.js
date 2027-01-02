import test from "node:test";
import assert from "node:assert/strict";
import {phaseOf,stateOf,personState,clock} from "./state.js";
import {NotAnswering,SignedOut} from "./dav.js";
const lost=Object.assign(new NotAnswering("x"),{lost:true});
test("a fault says who is silent: the connection, DAV, or the sign-in",()=>{
 assert.equal(phaseOf(new NotAnswering("x"),true),"silent");assert.equal(phaseOf(new NotAnswering("x"),false),"offline");assert.equal(phaseOf(lost,true),"offline");assert.equal(phaseOf(new SignedOut(),true),"signin");assert.equal(phaseOf(Error("odd"),true),"trouble");
});
test("the words name what waits, and never claim that something was sent",()=>{
 assert.deepEqual([stateOf({phase:"offline",waiting:2}).title,stateOf({phase:"offline",waiting:2}).text],["Offline","2 changes will be sent later."]);
 assert.equal(stateOf({phase:"silent",waiting:1}).text,"1 change waits here. Contacts keeps trying.");assert.equal(stateOf({phase:"silent",waiting:0}).text,"Contacts keeps trying.");
 assert.equal(stateOf({phase:"trouble",problem:"Odd.",waiting:1}).text,"Odd.");assert.match(stateOf({phase:"idle",waiting:0,last:Date.now()}).title,/the same in DAV/);assert.doesNotMatch(stateOf({phase:"idle",waiting:1,last:Date.now()}).title,/the same/);assert.equal(stateOf({phase:"idle",waiting:0}).title,"Not checked yet");
 assert.match(stateOf({phase:"idle",waiting:0,open:1,last:Date.now()}).title,/^Everything else is/);assert.equal(stateOf({phase:"idle",waiting:2,last:1,auto:false}).title,"2 changes wait here");
});
test("a person says it only when something holds the change up",()=>{
 assert.equal(personState({waiting:true},"running"),null);assert.equal(personState({waiting:false},"offline"),null);assert.match(personState({waiting:true},"offline").text,/back online/);assert.match(personState({waiting:true,refused:"Too large."},"idle").text,/^Too large\. It is saved on this device/);
});
test("another day is named",()=>{const now=new Date(2027,0,2,12).getTime();assert.doesNotMatch(clock(now-3600e3,now),/Jan/);assert.match(clock(now-86400e3,now),/1/);});
