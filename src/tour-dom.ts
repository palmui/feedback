import { createStore, createCleanupScope, listenToViewport, viewportBounds, type ReadableStore, type CleanupScope } from '@palmui/core';
import { mountDialog, type DialogBinding } from '@palmui/modal';
import { tourIndex, tourPadding, tourPosition } from './model.js';
import { tourLabels, type TourLabels } from './labels.js';
import type { TourProgress, TourStep } from './types.js';
import { activeElement, feedbackElement as el, feedbackGlyph as glyph, feedbackFlag as flag, feedbackButton, buttonText, feedbackId, feedbackProgress, feedbackContent, assertUniqueItems, type FeedbackContent } from './dom-helpers.js';

export interface NativeTourOptions {
  steps:readonly TourStep[];
  open?:boolean|undefined;
  step?:number|undefined;
  progress?:TourProgress|undefined;
  spotlightPadding?:number|undefined;
  scrollIntoView?:boolean|undefined;
  labels?:Partial<TourLabels>|undefined;
  controlledOpen?:boolean|undefined;
  controlledStep?:boolean|undefined;
  renderContent?:((step:TourStep,index:number,document:Document)=>FeedbackContent)|undefined;
  onOpenChange?:((open:boolean)=>void)|undefined;
  onStepChange?:((step:number)=>void)|undefined;
  onFinish?:(()=>void)|undefined;
  onSkip?:(()=>void)|undefined;
}
export interface NativeTourState {
  readonly open:boolean;
  readonly step:number;
  readonly count:number;
}
export interface NativeTourBinding extends ReadableStore<NativeTourState> {
  readonly element:HTMLDialogElement;
  setOpen(open:boolean):void;
  setStep(step:number):void;
  start(step?:number):void;
  back():void;
  next():void;
  skip():void;
  update(options:Partial<NativeTourOptions>):void;
  focus():void;
  destroy():void;
}
const mounted=new WeakSet<HTMLElement>();
/** A modal guided tour. Highlighted background elements are decorative, not interactive. */
export function mountTour(host:HTMLElement,initial:NativeTourOptions):NativeTourBinding{
  const document=host.ownerDocument,view=document.defaultView;
  if(!view||!host.isConnected||mounted.has(host))throw new Error('Tour requires a connected, unbound host');
  assertUniqueItems(initial.steps);
  const scope=createCleanupScope();
  let options={...initial},disposed=false,open=false,step=tourIndex(initial.step??0,initial.steps.length);
  let copy={...tourLabels,...options.labels};
  const snapshot=():NativeTourState=>Object.freeze({open,step,count:options.steps.length});
  const store=createStore<NativeTourState>(snapshot());
  const dialog=el(document,'dialog','palm-ui-dialog palm-ui-tour'),panel=el(document,'section','palm-ui-dialog__panel'),body=el(document,'div','palm-ui-dialog__body');
  const shade=el(document,'div','palm-ui-tour__shade'),spotlight=el(document,'div','palm-ui-tour__spotlight'),card=el(document,'section','palm-ui-tour__card');
  shade.setAttribute('aria-hidden','true');spotlight.setAttribute('aria-hidden','true');spotlight.hidden=true;
  const header=el(document,'header','palm-ui-feedback-heading'),title=el(document,'h2'),close=el(document,'button','palm-ui-dialog__close');
  title.id=feedbackId(document,'tour-title');title.setAttribute('aria-live','polite');dialog.setAttribute('aria-labelledby',title.id);
  close.type='button';close.append(glyph(document,'close',18));header.append(title,close);
  const description=el(document,'p'),custom=el(document,'div','palm-ui-tour__custom'),bar=feedbackProgress(document,'accent'),dots=el(document,'span','palm-ui-tour__dots');
  description.id=feedbackId(document,'tour-description');
  const actions=el(document,'div','palm-ui-feedback-actions'),skipButton=feedbackButton(document,copy.skip,'ghost'),fraction=el(document,'span','palm-ui-tour__fraction'),backButton=feedbackButton(document,copy.back,'ghost'),nextButton=feedbackButton(document,copy.next);
  nextButton.classList.add('palm-ui-tour__next');actions.append(skipButton,fraction,backButton,nextButton);card.append(header,description,custom,bar.element,dots,actions);body.append(shade,spotlight,card);panel.append(body);dialog.append(panel);
  let modal:DialogBinding|undefined,anchorScope:CleanupScope|undefined,target:HTMLElement|null=null,frame:number|undefined;
  let previousItem:TourStep|undefined,previousIndex=-1,previousRenderer:NativeTourOptions['renderContent'];
  let resize:ResizeObserver|undefined;
  function setText(node:HTMLElement,text:string){if(node.textContent!==text)node.textContent=text;}
  function publish(){if(!disposed){const next=snapshot(),before=store.getSnapshot();if(next.open!==before.open||next.step!==before.step||next.count!==before.count)store.setSnapshot(next);}}
  function clearPlacement(){
    flag(card,'data-anchored',false);card.style.removeProperty('--palm-ui-tour-left');card.style.removeProperty('--palm-ui-tour-top');
    spotlight.hidden=true;shade.hidden=false;
  }
  function resolveTarget():HTMLElement|null{
    const anchor=options.steps[step]?.target;
    try{
      const value=typeof anchor==='string'?document.querySelector(anchor):typeof anchor==='function'?anchor():anchor;
      return value instanceof view!.HTMLElement&&value.ownerDocument===document&&value.isConnected&&!dialog.contains(value)?value:null;
    }catch{return null;}
  }
  function replaceTarget(next:HTMLElement|null){
    if(target===next)return;
    if(target)resize?.unobserve(target);
    target=next;
    if(next)resize?.observe(next);
  }
  function visibleRect():DOMRect|undefined{
    if(!target?.isConnected||!target.getClientRects().length)return undefined;
    const visibility=view!.getComputedStyle(target).visibility;
    return visibility==='hidden'||visibility==='collapse'?undefined:target.getBoundingClientRect();
  }
  function position(){
    if(disposed||!open||!dialog.open)return;
    replaceTarget(resolveTarget());
    const rect=visibleRect(),viewport=viewportBounds(view!),padding=tourPadding(options.spotlightPadding??8);
    const result=rect?tourPosition(rect,{width:card.offsetWidth,height:card.offsetHeight},viewport,padding):undefined;
    if(!rect||!result){clearPlacement();return;}
    card.dataset.anchored='true';card.style.setProperty('--palm-ui-tour-left',result.x+'px');card.style.setProperty('--palm-ui-tour-top',result.y+'px');
    spotlight.style.left=rect.left-padding+'px';spotlight.style.top=rect.top-padding+'px';
    spotlight.style.width=rect.width+padding*2+'px';spotlight.style.height=rect.height+padding*2+'px';
    spotlight.hidden=false;shade.hidden=true;
  }
  function schedule(){
    if(disposed||!open||frame!==undefined)return;
    frame=view!.requestAnimationFrame(()=>{frame=undefined;position();});
  }
  function stopAnchor(){
    const current=anchorScope;anchorScope=undefined;
    if(frame!==undefined)view!.cancelAnimationFrame(frame);frame=undefined;
    current?.dispose();resize=undefined;target=null;clearPlacement();
  }
  function startAnchor(){
    stopAnchor();
    if(disposed||!open||!dialog.open)return;
    const current=createCleanupScope();anchorScope=current;
    try{
      const Resize=view!.ResizeObserver;
      if(Resize){resize=new Resize(schedule);resize.observe(card);current.add(()=>resize?.disconnect());}
      replaceTarget(resolveTarget());
      // A late-mounted or removed target must not leave a stale spotlight.
      const Mutation=view!.MutationObserver;
      if(Mutation&&document.documentElement){
        const observer=new Mutation(records=>{if(records.some(record=>!dialog.contains(record.target)))schedule();});
        observer.observe(document.documentElement,{childList:true,subtree:true,attributes:true,attributeFilter:['hidden','class','style']});current.add(()=>observer.disconnect());
      }
      current.add(listenToViewport(view!,schedule,schedule,schedule));
      const rect=visibleRect(),viewport=viewportBounds(view!);
      if(options.scrollIntoView!==false&&rect&&(rect.top<viewport.top||rect.bottom>viewport.top+viewport.height||rect.left<viewport.left||rect.right>viewport.left+viewport.width)){
        target?.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
      }
      position();schedule();
    }catch(error){stopAnchor();throw error;}
  }
  function render(){
    const focused=activeElement(dialog),owned=focused&&card.contains(focused);
    const item=options.steps[step],count=options.steps.length,progress=options.progress??'fraction';
    const changed=item!==previousItem||step!==previousIndex||options.renderContent!==previousRenderer;
    setText(title,item?.title??'');setText(description,item?.description??'');
    description.hidden=!item?.description;if(item?.description)dialog.setAttribute('aria-describedby',description.id);else dialog.removeAttribute('aria-describedby');
    if(changed){
      feedbackContent(custom,item&&options.renderContent?options.renderContent(item,step,document):undefined);
      previousItem=item;previousIndex=step;previousRenderer=options.renderContent;
    }
    custom.hidden=!custom.childNodes.length;
    close.setAttribute('aria-label',copy.close);buttonText(skipButton,copy.skip);buttonText(backButton,copy.back);
    buttonText(nextButton,step+1<count?copy.next:copy.finish);backButton.hidden=step<=0;
    bar.element.hidden=progress!=='bar';bar.update(Math.max(0,step+1),count,copy.progress);
    dots.hidden=progress!=='dots';dots.setAttribute('aria-label',Math.max(0,step+1)+' / '+count);
    if(progress==='dots'){
      while(dots.children.length>count)dots.lastElementChild?.remove();
      while(dots.children.length<count){const dot=el(document,'span');dot.setAttribute('aria-hidden','true');dots.append(dot);}
      Array.from(dots.children).forEach((dot,index)=>flag(dot,'data-current',index===step));
    }
    fraction.hidden=progress!=='fraction';setText(fraction,Math.max(0,step+1)+' / '+count);
    if(open&&dialog.open&&owned&&focused instanceof view!.HTMLElement&&(!focused.isConnected||focused.closest('[hidden],[inert]')||focused.matches(':disabled'))){
      const current=activeElement(dialog);
      if(!current||current===focused||current===document.body||!current.isConnected)nextButton.focus({preventScroll:true});
    }
  }
  function setOpen(value:boolean){
    if(disposed)return;const next=Boolean(value&&options.steps.length);
    if(next===open)return;
    open=next;
    if(open){render();modal?.controller.setOpen(true);startAnchor();}
    else {stopAnchor();modal?.controller.setOpen(false);}
    publish();
  }
  function setStep(value:number){
    if(disposed)return;const next=tourIndex(value,options.steps.length);if(next===step)return;
    step=next;render();if(open)startAnchor();publish();
  }
  function proposeStep(value:number){
    if(disposed||!open)return;
    const next=tourIndex(value,options.steps.length);if(next===step)return;
    if(!options.controlledStep)setStep(next);
    if(!disposed)options.onStepChange?.(next);
  }
  function dismiss(reason:'finish'|'skip'){
    if(disposed||!open)return false;
    if(!options.controlledOpen)setOpen(false);
    if(!disposed)options.onOpenChange?.(false);
    if(disposed||open)return false;
    if(reason==='finish')options.onFinish?.();else options.onSkip?.();
    return true;
  }
  function next(){if(!disposed&&open){if(step+1<options.steps.length)proposeStep(step+1);else dismiss('finish');}}
  function back(){if(!disposed&&open&&step>0)proposeStep(step-1);}
  function skip(){dismiss('skip');}
  function keydown(event:KeyboardEvent){
    if(disposed||!open||event.defaultPrevented||event.isComposing||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey)return;
    if(event.target instanceof view!.Element&&event.target.closest('input,textarea,select,[contenteditable]:not([contenteditable="false"])'))return;
    if(event.key==='ArrowLeft'){event.preventDefault();back();}
    else if(event.key==='ArrowRight'){event.preventDefault();next();}
  }
  function on<K extends keyof HTMLElementEventMap>(node:HTMLElement,type:K,handler:(event:HTMLElementEventMap[K])=>void){
    node.addEventListener(type,handler);scope.add(()=>node.removeEventListener(type,handler));
  }
  try{
    mounted.add(host);scope.add(()=>mounted.delete(host));scope.add(store.destroy);host.append(dialog);scope.add(()=>dialog.remove());
    modal=mountDialog(dialog,{panel,initialOpen:false,lockScroll:false,closeOnBackdrop:false,initialFocus:'.palm-ui-tour__next',
      onOpenChange:value=>value?false:dismiss('skip'),
      onForcedClose:()=>{if(disposed||!open)return;open=false;stopAnchor();publish();options.onOpenChange?.(false);},
      onEvent:event=>{if(event.type==='after-open'&&open)position();},
    });scope.add(()=>modal?.destroy());scope.add(stopAnchor);
    on(close,'click',skip);on(skipButton,'click',skip);on(backButton,'click',back);on(nextButton,'click',next);on(card,'keydown',keydown);
    render();if(initial.open)setOpen(true);
  }catch(error){scope.dispose();throw error;}
  return {
    element:dialog,getSnapshot:store.getSnapshot,subscribe:store.subscribe,setOpen,setStep,back,next,skip,
    start(index=0){if(disposed)return;setStep(index);setOpen(true);},
    focus(){if(!disposed&&open)modal?.controller.focus();},
    update(next){
      if(disposed)return;const before=options,candidate={...options,...next};assertUniqueItems(candidate.steps);
      const oldStep=step,oldItem=before.steps[oldStep];options=candidate;copy={...tourLabels,...options.labels};
      step=tourIndex(Object.hasOwn(next,'step')?next.step??0:step,options.steps.length);
      const show=(Object.hasOwn(next,'open')?Boolean(next.open):open)&&options.steps.length>0;
      render();
      if(show!==open)setOpen(show);
      else if(open){if(oldItem!==options.steps[step]||oldStep!==step)startAnchor();else schedule();}
      publish();
    },
    destroy(){if(disposed)return;disposed=true;scope.dispose();},
  };
}
