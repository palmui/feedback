import test from 'node:test';
import assert from 'node:assert/strict';
import {progressValue,spinnerDelay,spinnerDuration,createSpinnerController} from '../dist/index.js';
test('progress clamps invalid values and buffer, keeps indeterminate distinct from zero and bounds segments',()=>{
 assert.deepEqual(progressValue({value:null,max:0,buffer:50,segments:Infinity}),{limit:100,bounded:undefined,ratio:0,buffered:undefined,parts:10,filled:0,percent:'0%'});
 assert.equal(progressValue({value:0}).bounded,0);
 const value=progressValue({value:80,max:200,buffer:10,segments:100});
 assert.equal(value.ratio,.4);assert.equal(value.buffered,.4);assert.equal(value.parts,40);assert.equal(value.filled,16);
 assert.equal(progressValue({value:Infinity}).bounded,undefined);assert.equal(progressValue({value:-20}).bounded,0);
 assert.equal(progressValue({value:100,max:10,buffer:Infinity}).bounded,10);
 assert.equal(progressValue({value:1,max:3,segments:3}).filled,1);
});
test('spinner delay is SSR-safe, cancels stale callbacks and preserves cosmetic updates',()=>{
 const pending=[],controller=createSpinnerController({active:true,delay:100},(fn,delay)=>{const task={fn,delay,cancelled:false};pending.push(task);return ()=>{task.cancelled=true}});
 assert.equal(controller.getSnapshot().visible,false);assert.equal(pending.length,0);
 controller.connect();assert.equal(pending.length,1);assert.equal(pending[0].delay,100);
 controller.configure({active:true,delay:100});assert.equal(pending.length,1);
 controller.configure({active:false});assert.equal(pending[0].cancelled,true);pending[0].fn();assert.equal(controller.getSnapshot().visible,false);
 controller.configure({active:true});assert.equal(pending.length,2);
 pending[1].fn();assert.equal(controller.getSnapshot().visible,true);
 controller.restart();assert.equal(controller.getSnapshot().visible,false);assert.equal(pending.length,3);
 controller.destroy();pending[2].fn();assert.equal(controller.getSnapshot().visible,false);
 assert.equal(spinnerDelay(Infinity),0);assert.equal(spinnerDelay(1e20),2147483647);
 assert.equal(spinnerDuration(2),.5);assert.equal(spinnerDuration(Number.MIN_VALUE),1);assert.equal(spinnerDuration(-2),1);
});
test('reentrant spinner observer cannot schedule an obsolete timer',()=>{
 const pending=[],controller=createSpinnerController({active:true,delay:0},(fn,delay)=>{const job={fn,delay,cancelled:false};pending.push(job);return ()=>{job.cancelled=true}});
 controller.connect();assert.deepEqual(controller.getSnapshot(),{visible:true});
 let entered=0;
 const stop=controller.subscribe(()=>{if(!controller.getSnapshot().visible){entered++;controller.configure({active:false});}});
 try{
  controller.configure({delay:100});assert.equal(entered,1);assert.equal(pending.length,0);assert.equal(controller.getSnapshot().visible,false);
  stop();controller.configure({active:true});
  assert.equal(pending.length,1);assert.equal(pending[0].delay,100);
  pending[0].fn();assert.deepEqual(controller.getSnapshot(),{visible:true});
 }finally{stop();controller.destroy()}
});

test('spinner keeps delayed reveal scheduled when a subscriber throws',()=>{
 const pending=[];
 const controller=createSpinnerController({active:true,delay:0},(fn,delay)=>{const entry={fn,delay,cancelled:false};pending.push(entry);return ()=>{entry.cancelled=true};});
 controller.connect();
 const stop=controller.subscribe(()=>{throw Error('subscriber failure');});
 assert.throws(()=>controller.configure({delay:100}),AggregateError);
 assert.equal(controller.getSnapshot().visible,false);
 assert.equal(pending.length,1);assert.equal(pending[0].delay,100);
 stop();pending[0].fn();assert.equal(controller.getSnapshot().visible,true);
 controller.destroy();
});

test('spinner ignores retired callbacks during a live replacement and publishes only real visibility changes',()=>{
 const jobs=[],seen=[];
 const spinner=createSpinnerController({active:true,delay:100},(fn,delay)=>{
  const job={fn,delay,cancellations:0};jobs.push(job);
  return ()=>{job.cancellations++;};
 });
 const stop=spinner.subscribe(()=>seen.push(spinner.getSnapshot()));
 try{
  spinner.connect();spinner.connect();
  assert.equal(jobs.length,1);
  spinner.configure({delay:200});
  assert.equal(jobs.length,2);assert.equal(jobs[0].cancellations,1);assert.equal(jobs[1].delay,200);
  jobs[0].fn();assert.deepEqual(spinner.getSnapshot(),{visible:false});assert.deepEqual(seen,[]);
  jobs[1].fn();assert.deepEqual(seen,[{visible:true}]);
  spinner.restart();assert.deepEqual(seen,[{visible:true},{visible:false}]);assert.equal(jobs.length,3);
  jobs[1].fn();assert.deepEqual(spinner.getSnapshot(),{visible:false});
  spinner.destroy();spinner.destroy();assert.equal(jobs[2].cancellations,1);
  jobs[2].fn();spinner.configure({delay:0});spinner.connect();spinner.restart();
  assert.deepEqual(spinner.getSnapshot(),{visible:false});assert.equal(jobs.length,3);
  assert.deepEqual(seen,[{visible:true},{visible:false}]);
 }finally{stop();spinner.destroy()}
});
test('progress reports consistent bounds and segment filling on exact binary fractions',()=>{
 for(const segments of [2,3,7,10,40]){
  for(let value=0;value<=128;value++){
   const result=progressValue({value,segments,max:128,buffer:64});
   const expected=Array.from({length:segments},(_,index)=>index).filter(index=>128*index<value*segments).length;
   assert.equal(result.bounded,value);assert.equal(result.ratio,value/128);
   assert.equal(result.filled,expected,JSON.stringify({segments,value,result}));
   assert.equal(result.buffered,Math.max(value,64)/128);
   assert.equal(result.percent,Math.round(value*100/128)+'%');assert.equal(result.parts,segments);
   assert.ok(Object.isFrozen(result));
  }
 }
});
