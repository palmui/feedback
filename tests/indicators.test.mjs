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
 const pending=[];const controller=createSpinnerController({active:true,delay:0},(fn,delay)=>{pending.push({fn,delay});return ()=>{}});
 controller.connect();controller.subscribe(()=>{if(!controller.getSnapshot().visible)controller.configure({active:false});});
 controller.configure({delay:100});assert.equal(pending.length,0);assert.equal(controller.getSnapshot().visible,false);controller.destroy();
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
