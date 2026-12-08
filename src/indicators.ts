import { createStore, type ReadableStore } from '@palmui/core';
import type { ProgressScheduler } from './route-progress.js';

export interface ProgressValueOptions {
  value?:number|null|undefined;
  max?:number|undefined;
  buffer?:number|undefined;
  segments?:number|undefined;
}
export interface ProgressValueState {
  readonly limit:number;
  readonly bounded:number|undefined;
  readonly ratio:number;
  readonly buffered:number|undefined;
  readonly parts:number;
  readonly filled:number;
  readonly percent:string;
}
/** Normalize once for all visual variants and adapters. */
export function progressValue(options:ProgressValueOptions={}):ProgressValueState {
  const {value=null,max=100,buffer,segments=10}=options;
  const limit=Number.isFinite(max)&&max>0?max:100;
  const bounded=value===null||!Number.isFinite(value)?undefined:Math.min(Math.max(0,value),limit);
  const ratio=(bounded??0)/limit;
  const buffered=bounded!==undefined&&buffer!==undefined&&Number.isFinite(buffer)?Math.min(1,Math.max(ratio,buffer/limit)):undefined;
  const parts=Number.isFinite(segments)?Math.min(40,Math.max(2,Math.round(segments))):10;
  return Object.freeze({limit,bounded,ratio,buffered,parts,filled:Math.ceil(parts*ratio),percent:Math.round(ratio*100)+'%'});
}
export interface SpinnerTimingOptions { active?:boolean|undefined; delay?:number|undefined }
export interface SpinnerState {readonly visible:boolean}
export interface SpinnerController extends ReadableStore<SpinnerState> {
  connect():void;
  configure(options:Partial<SpinnerTimingOptions>):void;
  restart():void;
  destroy():void;
}
export function spinnerDelay(wait:number|undefined):number {
  return typeof wait==='number'&&Number.isFinite(wait)&&wait>0?Math.min(wait,2147483647):0;
}
export function spinnerDuration(speed=1):number {
  const seconds=speed>0&&Number.isFinite(speed)?1/speed:1;
  return Number.isFinite(seconds)&&seconds>0?seconds:1;
}
const defaultSchedule:ProgressScheduler=(callback,delay)=>{const timer=setTimeout(callback,delay);return ()=>clearTimeout(timer);};
/** SSR-safe controller: no timers until connect. Cosmetic updates never restart a pending delay. */
export function createSpinnerController(initial:SpinnerTimingOptions={},schedule:ProgressScheduler=defaultSchedule):SpinnerController {
  let options={...initial},connected=false,disposed=false,generation=0,cancel:(()=>void)|undefined;
  const active=()=>options.active!==false;
  const immediate=()=>active()&&spinnerDelay(options.delay)===0;
  const store=createStore<SpinnerState>(Object.freeze({visible:immediate()}));
  function publish(visible:boolean){if(!disposed&&store.getSnapshot().visible!==visible)store.setSnapshot(Object.freeze({visible}));}
  function stop(){generation++;const release=cancel;cancel=undefined;release?.();}
  function reset(){
    stop();const epoch=generation;
    try{publish(immediate());}
    finally{
      if(!disposed&&generation===epoch&&connected&&active()&&!store.getSnapshot().visible){
        cancel=schedule(()=>{if(disposed||epoch!==generation)return;cancel=undefined;publish(true);},spinnerDelay(options.delay));
      }
    }
  }
  return {
    getSnapshot:store.getSnapshot,subscribe:store.subscribe,
    connect(){if(!disposed&&!connected){connected=true;reset();}},
    configure(next){
      if(disposed)return;const previousActive=active(),previousDelay=spinnerDelay(options.delay);
      options={...options,...next};
      if(previousActive!==active()||previousDelay!==spinnerDelay(options.delay))reset();
    },
    restart(){if(!disposed)reset();},
    destroy(){if(disposed)return;disposed=true;stop();store.destroy();},
  };
}
