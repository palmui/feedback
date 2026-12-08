import { createCleanupScope, listenToViewport, viewportBounds, type Cleanup } from '@palmui/core';
import { tourPadding, tourPosition } from './model.js';
import type { FeedbackRect, TourStep } from './types.js';

export interface TourPlacement {
  readonly x:number;
  readonly y:number;
  readonly target:FeedbackRect;
  readonly spotlight:FeedbackRect;
}
export interface TourPlacementOptions {
  readonly card:HTMLElement;
  readonly target:TourStep['target'];
  readonly padding?:number|undefined;
  readonly scrollIntoView?:boolean|undefined;
  /** Ignore mutations inside this owned surface, including those made by the placement callback. */
  readonly surface?:HTMLElement|undefined;
  readonly onPlacement:(placement:TourPlacement|undefined)=>void;
}
export interface TourPlacementBinding {
  refresh():void;
  schedule():void;
  destroy():void;
}
function equalRect(a:FeedbackRect,b:FeedbackRect){
  return a.left===b.left&&a.top===b.top&&a.width===b.width&&a.height===b.height;
}
function equal(a:TourPlacement|undefined,b:TourPlacement|undefined){
  return a===b||!!a&&!!b&&a.x===b.x&&a.y===b.y&&equalRect(a.target,b.target)&&equalRect(a.spotlight,b.spotlight);
}
/** Browser-only observer shared by all Tour renderers. Importing the module is SSR safe.
 * The caller starts it for a visible card and destroys it on close or step replacement.
 */
export function observeTourPlacement(options:TourPlacementOptions):TourPlacementBinding{
  const {card,surface=card}=options,document=card.ownerDocument,view=document.defaultView;
  if(!view||!card.isConnected)throw new Error('Tour placement requires a connected card');
  const scope=createCleanupScope(),padding=tourPadding(options.padding??8);
  let frame:number|undefined,target:HTMLElement|null=null,disposed=false,resize:ResizeObserver|undefined;
  let previous:TourPlacement|undefined,initialized=false;
  let mutation:MutationObserver|undefined,stopViewport:Cleanup|undefined,observedTrees=new Set<ShadowRoot>();
  const anchored=options.target!==undefined&&options.target!==null&&options.target!=='';
  function resolveTarget(){
    try{
      const tree=card.getRootNode() as Document|ShadowRoot;
      const anchor=options.target,value=typeof anchor==='string'?(tree.querySelector(anchor)??document.querySelector(anchor)):typeof anchor==='function'?anchor():anchor;
      return value instanceof view!.HTMLElement&&value.ownerDocument===document&&value.isConnected&&!surface.contains(value)?value:null;
    }catch{return null;}
  }
  function replaceTarget(next:HTMLElement|null){
    if(target===next)return;
    if(target)resize?.unobserve(target);
    target=next;
    if(next)resize?.observe(next);
  }
  function syncTrees(){
    if(!anchored||disposed)return;
    const elements=target?[card,target]:[card];
    const trees=new Set<ShadowRoot>();
    for(const element of elements){
      let current:Element|null=element;
      while(current){
        const slot:HTMLSlotElement|null=current.assignedSlot;
        if(slot){current=slot;continue;}
        const parent:Element|null=current.parentElement;
        if(parent){current=parent;continue;}
        const tree=current.getRootNode();
        if(!('host' in tree))break;
        const shadow=tree as ShadowRoot;
        if(trees.has(shadow))break;
        trees.add(shadow);current=shadow.host;
      }
    }
    if(stopViewport&&trees.size===observedTrees.size&&[...trees].every(tree=>observedTrees.has(tree)))return;
    stopViewport?.();stopViewport=undefined;
    mutation?.disconnect();
    const settings:MutationObserverInit={childList:true,subtree:true,attributes:true,attributeFilter:['hidden','class','style','id']};
    if(document.documentElement)mutation?.observe(document.documentElement,settings);
    for(const tree of trees)mutation?.observe(tree,settings);
    stopViewport=listenToViewport(view!,schedule,schedule,schedule,elements);
    observedTrees=trees;
  }
  function visibleRect():DOMRect|undefined{
    if(!target?.isConnected||!target.getClientRects().length)return undefined;
    const visibility=view!.getComputedStyle(target).visibility;
    return visibility==='hidden'||visibility==='collapse'?undefined:target.getBoundingClientRect();
  }
  function emit(next:TourPlacement|undefined){
    if(disposed||initialized&&equal(previous,next))return;
    initialized=true;previous=next;options.onPlacement(next);
  }
  function refresh(){
    if(disposed)return;
    if(!card.isConnected||!card.getClientRects().length){emit(undefined);return;}
    const resolved=resolveTarget();
    if(disposed)return;
    replaceTarget(resolved);syncTrees();
    const rect=visibleRect(),viewport=viewportBounds(view!);
    const result=rect?tourPosition(rect,{width:card.offsetWidth,height:card.offsetHeight},viewport,padding):undefined;
    if(!rect||!result){emit(undefined);return;}
    emit(Object.freeze({...result,target:Object.freeze({left:rect.left,top:rect.top,width:rect.width,height:rect.height}),
      spotlight:Object.freeze({left:rect.left-padding,top:rect.top-padding,width:rect.width+2*padding,height:rect.height+2*padding})}));
  }
  function schedule(){
    if(disposed||frame!==undefined)return;
    frame=view!.requestAnimationFrame(()=>{frame=undefined;refresh();});
  }
  function destroy(){
    if(disposed)return;disposed=true;
    if(frame!==undefined)view!.cancelAnimationFrame(frame);frame=undefined;
    try{scope.dispose();}finally{target=null;resize=undefined;mutation=undefined;stopViewport=undefined;observedTrees.clear();}
  }
  try{
    // Do not install any observers for unanchored introductory steps.
    if(anchored){
      const Resize=view.ResizeObserver;
      if(Resize){const observer=new Resize(schedule);resize=observer;observer.observe(card);scope.add(()=>observer.disconnect());}
      const initialTarget=resolveTarget();
      replaceTarget(initialTarget);
      const Mutation=view.MutationObserver;
      if(Mutation){
        mutation=new Mutation(records=>{if(records.some(record=>!surface.contains(record.target)))schedule();});
        scope.add(()=>mutation?.disconnect());
      }
      scope.add(()=>stopViewport?.());
      syncTrees();
      const rect=visibleRect(),viewport=viewportBounds(view);
      if(options.scrollIntoView!==false&&rect&&(rect.top<viewport.top||rect.bottom>viewport.top+viewport.height||rect.left<viewport.left||rect.right>viewport.left+viewport.width)){
        initialTarget?.scrollIntoView({block:'center',inline:'nearest',behavior:'instant'});
      }
    }
    refresh();if(options.target)schedule();
  }catch(error){destroy();throw error;}
  return {refresh,schedule,destroy};
}
