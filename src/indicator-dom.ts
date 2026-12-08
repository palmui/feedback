import { type ReadableStore } from '@palmui/core';
import { progressValue, createSpinnerController, spinnerDuration, type ProgressValueOptions, type ProgressValueState, type SpinnerTimingOptions, type SpinnerState } from './indicators.js';
import type { NativeFeedbackSize, NativeFeedbackTone } from './binding.js';
import { feedbackElement as el, feedbackFlag as flag } from './dom-helpers.js';

export type NativeProgressVariant='bar'|'segmented'|'ring';
export type NativeSpinnerVariant='ring'|'sweeping-arc'|'dots'|'bars'|'pulse'|'orbit'|'spokes';
export interface NativeProgressOptions extends ProgressValueOptions {
  variant?:NativeProgressVariant|undefined;
  size?:NativeFeedbackSize|undefined;
  tone?:NativeFeedbackTone|'current'|undefined;
  label?:string|undefined;
  showValue?:boolean|undefined;
}
export interface NativeSpinnerOptions extends SpinnerTimingOptions {
  variant?:NativeSpinnerVariant|undefined;
  size?:NativeFeedbackSize|undefined;
  tone?:NativeFeedbackTone|'current'|undefined;
  label?:string|undefined;
  speed?:number|undefined;
}
export interface NativeProgressBinding {
  readonly element:HTMLDivElement;
  getSnapshot():ProgressValueState;
  update(options:Partial<NativeProgressOptions>):void;
  destroy():void;
}
export interface NativeSpinnerBinding extends ReadableStore<SpinnerState> {
  readonly element:HTMLSpanElement;
  update(options:Partial<NativeSpinnerOptions>):void;
  restart():void;
  destroy():void;
}
const ns='http://www.w3.org/2000/svg';
function circle(document:Document,cls:string,radius:number,pathLength?:number){
  const node=document.createElementNS(ns,'circle');node.setAttribute('class',cls);node.setAttribute('cx','20');node.setAttribute('cy','20');node.setAttribute('r',String(radius));
  if(pathLength!==undefined)node.setAttribute('pathLength',String(pathLength));return node;
}
function ring(document:Document,cls=''){
  const node=document.createElementNS(ns,'svg');if(cls)node.setAttribute('class',cls);node.setAttribute('viewBox','0 0 40 40');node.setAttribute('aria-hidden','true');return node;
}
function attach(parent:HTMLElement,node:HTMLElement,show:boolean){
  if(show){if(node.parentNode!==parent)parent.append(node);}else node.remove();
}
/** The progress element is owned by the renderer; its host and siblings are never replaced. */
export function mountProgress(host:HTMLElement,initial:NativeProgressOptions={}):NativeProgressBinding {
  const document=host.ownerDocument,root=el(document,'div','palm-ui-progress');
  root.setAttribute('role','progressbar');root.setAttribute('aria-valuemin','0');
  const svg=ring(document,'palm-ui-progress__ring'),ringTrack=circle(document,'palm-ui-progress__ring-track',17),ringFill=circle(document,'palm-ui-progress__ring-fill',17,100);
  svg.append(ringTrack,ringFill);
  const track=el(document,'div','palm-ui-progress__track'),fill=el(document,'span','palm-ui-progress__fill'),buffer=el(document,'span','palm-ui-progress__buffer'),label=el(document,'span','palm-ui-progress__value');
  track.setAttribute('aria-hidden','true');label.setAttribute('aria-hidden','true');
  let options={...initial},state=progressValue(options),disposed=false,layout:'ring'|'segments'|'bar'|undefined;
  const parts:HTMLSpanElement[]=[];
  function render(){
    const variant=options.variant??'bar',indeterminate=state.bounded===undefined;
    root.dataset.variant=variant;root.dataset.size=options.size??'md';root.dataset.tone=options.tone??'accent';
    root.setAttribute('aria-label',options.label??'Прогресс');root.setAttribute('aria-valuemax',String(state.limit));
    if(indeterminate)root.removeAttribute('aria-valuenow');else root.setAttribute('aria-valuenow',String(state.bounded));
    flag(root,'data-indeterminate',indeterminate);
    root.style.setProperty('--palm-ui-progress-value',String(state.ratio));
    if(state.buffered!==undefined)root.style.setProperty('--palm-ui-progress-buffer',String(state.buffered));else root.style.removeProperty('--palm-ui-progress-buffer');
    const next=variant==='ring'?'ring':variant==='segmented'&&!indeterminate?'segments':'bar';
    if(layout!==next){layout=next;root.replaceChildren(next==='ring'?svg:track);track.replaceChildren();parts.length=0;if(next==='bar')track.append(fill);}
    if(next==='ring'){
      if(state.bounded===0)ringFill.setAttribute('opacity','0');else ringFill.removeAttribute('opacity');
      ringFill.setAttribute('stroke-dasharray',indeterminate?'25 100':state.ratio*100+' 100');
    }else if(next==='segments'){
      while(parts.length>state.parts)parts.pop()?.remove();
      while(parts.length<state.parts){const part=el(document,'span','palm-ui-progress__segment');parts.push(part);track.append(part);}
      parts.forEach((part,index)=>flag(part,'data-filled',index<state.filled));
    }else{
      if(state.buffered!==undefined){if(buffer.parentNode!==track)track.prepend(buffer);}else buffer.remove();
    }
    label.textContent=state.percent;attach(root,label,!!options.showValue&&!indeterminate);
  }
  render();host.append(root);
  return {element:root,getSnapshot:()=>state,update(next){if(disposed)return;options={...options,...next};state=progressValue(options);render();},destroy(){if(disposed)return;disposed=true;root.remove();}};
}
/** Delay is shared with Vue; only the SVG/spans belong to this renderer. */
export function mountSpinner(host:HTMLElement,initial:NativeSpinnerOptions={}):NativeSpinnerBinding{
  const document=host.ownerDocument,root=el(document,'span','palm-ui-spinner');
  root.setAttribute('role','status');
  let options={...initial},disposed=false,variant:NativeSpinnerVariant|undefined;
  const controller=createSpinnerController(initial);
  function render(){
    if(disposed)return;const next=options.variant??'ring';
    root.setAttribute('aria-label',options.label??'Загрузка');root.dataset.variant=next;root.dataset.size=options.size??'md';root.dataset.tone=options.tone??'current';
    root.style.setProperty('--palm-ui-spinner-duration',spinnerDuration(options.speed)+'s');
    if(variant!==next){
      variant=next;root.replaceChildren();
      if(next==='ring'||next==='sweeping-arc'){
        const svg=ring(document);if(next==='ring')svg.append(circle(document,'palm-ui-spinner__track',16));svg.append(circle(document,'palm-ui-spinner__arc',16,100));root.append(svg);
      }else{
        const count=next==='spokes'?8:next==='dots'||next==='bars'?3:1;
        for(let index=0;index<count;index++){const part=el(document,'span','palm-ui-spinner__part');part.setAttribute('aria-hidden','true');if(count>1)part.style.setProperty('--palm-ui-spinner-index',String(index));root.append(part);}
      }
    }
    attach(host,root,controller.getSnapshot().visible);
  }
  const unsubscribe=controller.subscribe(render);
  try{render();controller.connect();}catch(error){unsubscribe();controller.destroy();root.remove();throw error;}
  return {
    element:root,getSnapshot:controller.getSnapshot,subscribe:controller.subscribe,
    update(next){if(disposed)return;options={...options,...next};controller.configure({active:options.active,delay:options.delay});render();},
    restart(){if(!disposed){root.remove();controller.restart();render();}},
    destroy(){if(disposed)return;disposed=true;unsubscribe();controller.destroy();root.remove();},
  };
}
