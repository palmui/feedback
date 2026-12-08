import { createStore, type ReadableStore } from '@palmui/core';

export interface RouteProgressOptions {
  active?: boolean | undefined;
  value?: number | undefined;
  delay?: number | undefined;
  finishDelay?: number | undefined;
}
export interface RouteProgressState {readonly active:boolean;readonly shown:boolean;readonly value:number}
export interface RouteProgressController extends ReadableStore<RouteProgressState>{
  connect():void;
  configure(options:Partial<RouteProgressOptions>):void;
  start():void;
  finish():void;
  destroy():void;
}
/** Scheduler returns idempotent cancellation; it must schedule asynchronously. */
export type ProgressScheduler=(callback:()=>void,delay:number)=>()=>void;
const defaultSchedule:ProgressScheduler=(callback,delay)=>{const timer=setTimeout(callback,delay);return ()=>clearTimeout(timer);};
const duration=(ms:number|undefined,fallback:number)=>typeof ms==='number'&&Number.isFinite(ms)?Math.min(2147483647,Math.max(0,ms)):fallback;
const explicit=(value:number|undefined):value is number=>typeof value==='number'&&Number.isFinite(value);
/** No timers are created until connect(), so construction is SSR-safe. */
export function createRouteProgressController(initial:RouteProgressOptions={},schedule:ProgressScheduler=defaultSchedule):RouteProgressController{
  let options={...initial},active=Boolean(initial.active),shown=active&&duration(initial.delay,150)===0,estimate=8,connected=false,disposed=false;
  let generation=0,cancel:(()=>void)|undefined;
  const state=():RouteProgressState=>Object.freeze({active,shown,value:active?explicit(options.value)?Math.max(0,Math.min(100,options.value)):estimate:100});
  const store=createStore<RouteProgressState>(state());
  function publish(){if(disposed)return;const previous=store.getSnapshot(),next=state();if(previous.active!==next.active||previous.shown!==next.shown||previous.value!==next.value)store.setSnapshot(next);}
  function stop(){generation++;const release=cancel;cancel=undefined;release?.();}
  function later(action:()=>void,delay:number){
    const epoch=generation;
    cancel=schedule(()=>{if(disposed||generation!==epoch)return;cancel=undefined;action();},delay);
  }
  function tick(){
    if(!active||!shown||disposed||explicit(options.value)||estimate>=92-1e-8)return;
    const epoch=generation;
    later(()=>{estimate+=(92-estimate)*.12;try{publish();}finally{if(generation===epoch)tick();}},180);
  }
  function reconcile(){
    stop();if(!connected||disposed)return;
    if(active){
      if(shown)tick();
      else if(duration(options.delay,150)===0){const epoch=generation;shown=true;try{publish();}finally{if(generation===epoch)tick();}}
      else later(()=>{if(!active)return;const epoch=generation;shown=true;try{publish();}finally{if(generation===epoch)tick();}},duration(options.delay,150));
    }else if(shown){
      later(()=>{if(active)return;shown=false;publish();},duration(options.finishDelay,220));
    }
  }
  function configure(next:Partial<RouteProgressOptions>){
    if(disposed)return;
    const previous=options,wasActive=active;
    options={...options,...next};active=Boolean(options.active);
    if(active&&!wasActive)estimate=8;
    if(!connected)shown=active&&duration(options.delay,150)===0;
    const epoch=generation;
    try{publish();}
    finally{
      if(generation===epoch&&(wasActive!==active||previous.delay!==options.delay||previous.finishDelay!==options.finishDelay||explicit(previous.value)!==explicit(options.value)))reconcile();
    }
  }
  return {
    getSnapshot:store.getSnapshot,subscribe:store.subscribe,configure,
    connect(){if(!disposed&&!connected){connected=true;reconcile();}},
    start(){configure({active:true});},finish(){configure({active:false});},
    destroy(){if(disposed)return;disposed=true;stop();store.destroy();},
  };
}
