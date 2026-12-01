import test from "node:test";
import assert from "node:assert/strict";
import {initialRead,startRead,finishRead,failRead,readLabel,autoDue} from "./read-status.js";
test("directory status tracks successful reads, failures and collection isolation",()=>{
 const initial=initialRead();
 const started=startRead(initial,"/a/");
 assert.equal(started.phase,"reading");
 assert.equal(started.lastSuccess,null);
 const ready=finishRead(started,123);
 assert.equal(ready.phase,"ready");
 assert.match(readLabel(ready),/^Last successful read:/);
 const failed=failRead(startRead(ready,"/a/"));
 assert.equal(failed.lastSuccess,123);
 assert.match(readLabel(failed),/^Read failed/);
 assert.equal(startRead(failed,"/b/").lastSuccess,null);
 assert.deepEqual(startRead(failed,""),initial);
 assert.deepEqual(finishRead(initial,1),initial);
 assert.equal(finishRead(startRead(failed,"/a/"),456).lastSuccess,456);
});

test("automatic read waits for interval and stops after failure",()=>{
 const ready=finishRead(startRead(initialRead(),"/a/"),1000);
 assert.equal(autoDue(ready,60999),false);
 assert.equal(autoDue(ready,61000),true);
 assert.equal(autoDue(ready,999),false);
 assert.equal(autoDue(startRead(ready,"/a/"),120000),false);
 assert.equal(autoDue(failRead(startRead(ready,"/a/")),120000),false);
 assert.equal(autoDue(initialRead(),120000),false);
});
