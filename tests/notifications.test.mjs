import assert from 'node:assert/strict';
import test from 'node:test';
import { createPalmNotifier } from '../dist/notifications.js';

test('decorates all tones, preserves options and prevents HTML interpretation', () => {
  const tones = ['simple','success','info','warning','error'];
  const engine = Object.fromEntries(tones.map(tone => [tone, options => ({ tone, options })]));
  let destroys = 0, clears = 0;
  Object.assign(engine, { destroy() { destroys++; }, removeAll() { clears++; } });
  const notifier = createPalmNotifier(engine);
  const input = Object.freeze({message:'<b>text</b>', classes:'custom palm-ui-notification', duration:1000, allowHtml:true});
  for (const tone of tones) assert.deepEqual(notifier.show(tone, input), {
    tone, options:{...input, classes:'palm-ui-notification custom', allowHtml:false},
  });
  assert.throws(() => notifier.show('destroy', input), /Unknown/);
  assert.throws(() => createPalmNotifier(engine), /already owned/);
  notifier.removeAll();
  assert.equal(clears, 1);
  notifier.destroy(); notifier.destroy();
  assert.equal(destroys, 1);
  assert.throws(() => notifier.show('success', input), /destroyed/);
  assert.throws(() => notifier.removeAll(), /destroyed/);
});

test('adapter preserves the real engine receiver, forwards option identity and returns the original handle',()=>{
 const tones=['simple','success','info','warning','error'],calls=[];
 const action=()=>{},details=Object.freeze({action}),handles=new Map(tones.map(tone=>[tone,Object.freeze({tone})]));
 const engine={};
 for(const tone of tones)engine[tone]=function(options){calls.push([tone,this,options]);return handles.get(tone);};
 engine.removeAll=function(){calls.push(['clear',this]);};
 engine.destroy=function(){calls.push(['destroy',this]);};
 const notifier=createPalmNotifier(engine);
 assert.equal(notifier.instance,engine);
 const input=Object.freeze({message:'<b>Plain text</b>',classes:'  custom  palm-ui-notification custom ',allowHtml:true,duration:25,details});
 for(const tone of tones){
  const returned=notifier.show(tone,input);
  assert.equal(returned,handles.get(tone));
  const [called,receiver,passed]=calls.at(-1);
  assert.equal(called,tone);assert.equal(receiver,engine);
  assert.notEqual(passed,input);
  assert.equal(passed.details,details);assert.equal(passed.details.action,action);
  assert.deepEqual(passed,{...input,classes:'palm-ui-notification custom',allowHtml:false});
 }
 assert.deepEqual(calls.map(call=>call[0]),tones);
 assert.throws(()=>notifier.show('removeAll',input),/Unknown notification tone/);
 assert.equal(calls.length,5);
 notifier.removeAll();notifier.destroy();notifier.destroy();
 assert.deepEqual(calls.slice(5),[['clear',engine],['destroy',engine]]);
 assert.throws(()=>notifier.show('simple',input),/destroyed/);
 assert.throws(()=>notifier.removeAll(),/destroyed/);
 assert.equal(calls.length,7);
});
test('failed engine teardown remains terminal and cannot invoke the engine a second time',()=>{
 const failure=new Error('engine cleanup failed'),calls=[];
 const engine={simple(){calls.push('simple')},success(){},info(){},warning(){},error(){},removeAll(){calls.push('clear')},
  destroy(){calls.push('destroy');throw failure;}};
 const notifier=createPalmNotifier(engine);
 assert.throws(()=>notifier.destroy(),error=>error===failure);
 notifier.destroy();
 assert.throws(()=>notifier.show('simple',{message:'late'}),/destroyed/);
 assert.throws(()=>notifier.removeAll(),/destroyed/);
 assert.deepEqual(calls,['destroy']);
});
