import test from 'node:test';
import assert from 'node:assert/strict';
import {resolveFeedbackHref,normalizeConsentSelection,sameConsentCategories,sameConsentSelection,parseConsentSelection,serializeConsentSelection,checklistProgress,toggleChecklistItem,toggleTimelineKey,groupTimelineEvents,tourIndex,tourPosition,tourPadding,notificationCount,createRouteProgressController} from '../dist/index.js';
test('consent restores required categories, ignores removed IDs, respects policy version and malformed storage',()=>{
 const categories=[{id:'necessary',label:'Necessary',required:true},{id:'analytics',label:'Analytics'},{id:'ads',label:'Ads'}];
 assert.deepEqual(normalizeConsentSelection(categories,['analytics','unknown','analytics']),['necessary','analytics']);
 const stored=serializeConsentSelection(2,['analytics','unknown']);
 assert.deepEqual(parseConsentSelection(stored,2,categories),['necessary','analytics']);
 assert.equal(parseConsentSelection(stored,3,categories),null);
 assert.equal(parseConsentSelection('{"version":2,"value":[1]}',2,categories),null);
 assert.equal(parseConsentSelection('invalid',2,categories),null);
});
test('checklist counts required tasks only and preserves externally completed IDs',()=>{
 const items=[{id:'a',title:'A',done:true},{id:'b',title:'B',description:'Details'},{id:'c',title:'C',optional:true}];
 const state=checklistProgress(items,['c','other']);
 assert.equal(state.count,1);assert.equal(state.total,2);assert.equal(state.firstIncomplete,'b');assert.equal(state.complete,false);
 assert.equal(checklistProgress(items,toggleChecklistItem(['c','other'],'b',true)).complete,true);
 assert.deepEqual(toggleTimelineKey(['a','b'],'a'),['b']);
});
test('timeline grouping uses civil dates in explicit time zones and retains order',()=>{
 const items=[{id:'a',title:'A',date:'2026-07-16T00:15:00Z'},{id:'b',title:'B',date:'2026-07-16T04:30:00Z'},{id:'c',title:'C',date:'invalid'}];
 const groups=[...groupTimelineEvents(items,{locale:'en',timeZone:'America/New_York',groupByDay:true,now:'2026-07-16T12:00:00Z'}).values()];
 assert.deepEqual(groups.map(g=>g.entries.map(e=>e.item.id)),[['a'],['b'],['c']]);
 assert.equal(groups[0].label,'yesterday');assert.equal(groups[1].label,'today');assert.equal(groups[2].entries[0].date,null);
 assert.equal(groupTimelineEvents(items,{locale:'en',timeZone:'UTC'}).size,1);
});
test('tour geometry clamps to viewport, flips above a target and rejects invisible bounds',()=>{
 assert.equal(tourIndex(0,0),-1);assert.equal(tourIndex(NaN,3),0);assert.equal(tourIndex(8,3),2);
 assert.equal(tourPadding(100),48);
 const viewport={left:0,top:0,width:400,height:300},card={width:200,height:100};
 assert.deepEqual(tourPosition({left:350,top:250,width:40,height:30},card,viewport),{x:188,y:130});
 assert.equal(tourPosition({left:500,top:0,width:10,height:10},card,viewport),undefined);
 assert.deepEqual(notificationCount(100,99),{unread:100,limit:99,badge:'99+'});
 assert.equal(notificationCount(-5).badge,'0');
});
function clock(){
 let now=0,id=0;const tasks=new Map();
 return {schedule(fn,delay){const key=++id;tasks.set(key,{fn,due:now+delay});return ()=>tasks.delete(key)},
 advance(ms){const end=now+ms;while(true){const next=[...tasks].sort((a,b)=>a[1].due-b[1].due)[0];if(!next||next[1].due>end)break;tasks.delete(next[0]);now=next[1].due;next[1].fn();}now=end;},count:()=>tasks.size};
}
test('route progress has no SSR timers and suppresses short loads',()=>{
 const c=clock(),p=createRouteProgressController({active:true},c.schedule);
 assert.equal(c.count(),0);p.connect();c.advance(100);p.finish();c.advance(500);
 assert.deepEqual(p.getSnapshot(),{active:false,shown:false,value:100});assert.equal(c.count(),0);p.destroy();
});
test('route progress delays, estimates, resumes without stale hide and cleans up',()=>{
 const c=clock(),p=createRouteProgressController({delay:100,finishDelay:200},c.schedule);
 p.connect();p.start();c.advance(100);assert.equal(p.getSnapshot().shown,true);assert.equal(p.getSnapshot().value,8);
 c.advance(180);assert.ok(p.getSnapshot().value>8);
 p.configure({value:60});assert.equal(p.getSnapshot().value,60);assert.equal(c.count(),0);
 p.finish();assert.deepEqual(p.getSnapshot(),{active:false,shown:true,value:100});c.advance(100);
 p.start();c.advance(150);assert.equal(p.getSnapshot().shown,true);p.finish();c.advance(200);assert.equal(p.getSnapshot().shown,false);
 p.destroy();p.destroy();assert.equal(c.count(),0);
});

test('semantic consent policy equality accepts copied categories but rejects changed obligations and labels',()=>{
 const categories=[{id:'a',label:'Required',required:true},{id:'b',label:'Optional'}];
 assert.equal(sameConsentCategories(categories,categories.map(item=>({...item}))),true);
 assert.equal(sameConsentCategories(categories,[{...categories[0],required:false},categories[1]]),false);
 assert.equal(sameConsentCategories(categories,[categories[0],{...categories[1],label:'Changed'}]),false);
 assert.equal(sameConsentSelection(['a'],['a']),true);assert.equal(sameConsentSelection(['a'],null),false);
});

test('reentrant route progress observers cannot create two estimation timers',()=>{
 const c=clock(),p=createRouteProgressController({delay:0},c.schedule);
 p.connect();
 let changed=false;
 p.subscribe(()=>{
   if(p.getSnapshot().shown&&!changed){changed=true;p.configure({finishDelay:300});}
 });
 p.start();
 assert.equal(p.getSnapshot().shown,true);assert.equal(c.count(),1);
 c.advance(180);
 assert.equal(p.getSnapshot().value,8+(92-8)*.12);assert.equal(c.count(),1);
 p.destroy();assert.equal(c.count(),0);
});

test('feedback href resolution is consistent on server and browser and rejects executable URL protocols',()=>{
 for(const href of ['javascript:alert(1)',' JaVaScRiPt:alert(1)','java\tscript:alert(1)','data:text/html,Hello','file:///tmp/test','blob:https://example.com/id',' ','http://[invalid']){
   assert.equal(resolveFeedbackHref(href),undefined);
 }
 for(const href of ['/privacy','./setup','#details','https://example.com/privacy','mailto:help@example.com','tel:+12345678']){
   assert.equal(resolveFeedbackHref(href),href);
   assert.equal(resolveFeedbackHref(href,'https://example.com/app/'),href);
 }
 assert.equal(resolveFeedbackHref('/privacy','file:///tmp/index.html'),undefined);
 assert.equal(resolveFeedbackHref('blob:https://example.com/id',undefined,true),'blob:https://example.com/id');
 assert.equal(resolveFeedbackHref('mailto:help@example.com',undefined,true),undefined);
});

test('route progress keeps its timer contract when a subscriber throws',()=>{
 const c=clock(),p=createRouteProgressController({delay:100,finishDelay:200},c.schedule);
 p.connect();
 const stop=p.subscribe(()=>{throw Error('subscriber failure');});
 assert.throws(()=>p.start(),AggregateError);
 assert.equal(c.count(),1);
 assert.throws(()=>c.advance(100),AggregateError);
 assert.equal(p.getSnapshot().shown,true);assert.equal(c.count(),1);
 assert.throws(()=>c.advance(180),AggregateError);
 assert.ok(p.getSnapshot().value>8);assert.equal(c.count(),1);
 assert.throws(()=>p.finish(),AggregateError);
 assert.equal(c.count(),1);
 stop();c.advance(200);
 assert.equal(p.getSnapshot().shown,false);assert.equal(c.count(),0);
 p.destroy();
});

test('retired reveal, estimate and hide callbacks cannot change a newer route progress activation',()=>{
 const jobs=[],observed=[];
 const p=createRouteProgressController({delay:100,finishDelay:200},(fn,delay)=>{
  const job={fn,delay,cancelled:0};jobs.push(job);
  return ()=>{job.cancelled++;};
 });
 const stop=p.subscribe(()=>observed.push(p.getSnapshot()));
 const read=()=>p.getSnapshot();
 try{
  p.connect();p.start();
  assert.equal(jobs.length,1);assert.equal(jobs[0].delay,100);
  assert.deepEqual(read(),{active:true,shown:false,value:8});
  p.finish();
  assert.equal(jobs[0].cancelled,1);
  p.start();assert.equal(jobs.length,2);
  const pending=read(),count=observed.length;
  jobs[0].fn();assert.equal(read(),pending);assert.equal(observed.length,count);assert.equal(jobs.length,2);
  jobs[1].fn();assert.deepEqual(read(),{active:true,shown:true,value:8});
  assert.equal(jobs.length,3);assert.equal(jobs[2].delay,180);
  p.configure({value:40});
  assert.equal(jobs[2].cancelled,1);
  const explicit=read();assert.deepEqual(explicit,{active:true,shown:true,value:40});
  jobs[2].fn();assert.equal(read(),explicit);assert.equal(jobs.length,3);
  p.finish();assert.deepEqual(read(),{active:false,shown:true,value:100});
  assert.equal(jobs.length,4);assert.equal(jobs[3].delay,200);
  p.start();assert.equal(jobs[3].cancelled,1);
  const resumed=read();assert.deepEqual(resumed,{active:true,shown:true,value:40});
  jobs[3].fn();assert.equal(read(),resumed);
  p.finish();assert.equal(jobs.length,5);
  jobs[4].fn();assert.deepEqual(read(),{active:false,shown:false,value:100});
  p.start();assert.equal(jobs.length,6);
  p.destroy();p.destroy();assert.equal(jobs[5].cancelled,1);
  const last=read(),notifications=observed.length;
  jobs[5].fn();p.start();p.finish();p.connect();
  assert.equal(read(),last);assert.equal(observed.length,notifications);assert.equal(jobs.length,6);
 }finally{stop();p.destroy();}
});
