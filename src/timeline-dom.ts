import { createStore, type ReadableStore } from '@palmui/core';
import { groupTimelineEvents } from './timeline.js';
import { toggleTimelineKey } from './model.js';
import type { TimelineEvent, TimelineLabels, TimelineProps, TimelineEntry } from './types.js';
import { feedbackElement as el, feedbackFlag as flag, feedbackGlyph as glyph, feedbackButton, buttonText, feedbackId, activeElement, assertUniqueItems, sameKeys, uniqueKeys, feedbackContent, safeFeedbackHref, type FeedbackContent } from './dom-helpers.js';

export const timelineLabels: Readonly<TimelineLabels>=Object.freeze({empty:'Событий пока нет',loading:'Загрузка событий',loadMore:'Показать ещё',complete:'Завершено',current:'Текущий этап',upcoming:'Предстоит',error:'Ошибка'});
export interface NativeTimelineEventContext { readonly item:TimelineEvent; readonly expanded:boolean; readonly document:Document }
export interface NativeTimelineOptions extends TimelineProps {
  expandedKeys?:readonly string[]|undefined;
  controlledExpanded?:boolean|undefined;
  onExpandedChange?:((keys:readonly string[])=>void)|undefined;
  onLoadMore?:(()=>void)|undefined;
  renderMarker?:((context:NativeTimelineEventContext)=>FeedbackContent)|undefined;
  renderTitle?:((context:NativeTimelineEventContext)=>FeedbackContent)|undefined;
  renderDescription?:((context:NativeTimelineEventContext)=>FeedbackContent)|undefined;
  renderDetails?:((context:NativeTimelineEventContext)=>FeedbackContent)|undefined;
  renderEmpty?:((document:Document)=>FeedbackContent)|undefined;
}
export interface NativeTimelineState { readonly expandedKeys:readonly string[] }
export interface NativeTimelineBinding extends ReadableStore<NativeTimelineState> {
  readonly element:HTMLDivElement;
  setExpandedKeys(keys:readonly string[]):void;
  update(options:Partial<NativeTimelineOptions>):void;
  focus(options?:FocusOptions):void;
  destroy():void;
}
interface EventView {
  node:HTMLLIElement; marker:HTMLDivElement; time:HTMLTimeElement; body:HTMLDivElement;
  title:HTMLButtonElement|HTMLDivElement; titleContent:HTMLSpanElement; status:HTMLSpanElement;
  description:HTMLDivElement; details:HTMLDivElement; item:TimelineEvent; expanded:boolean;
}
interface DayView { node:HTMLElement; title:HTMLHeadingElement; list:HTMLOListElement }
const mounted=new WeakSet<HTMLElement>();
function avatar(document:Document,item:TimelineEvent):HTMLElement{
  const actor=item.actor?.trim()??'',node=el(document,'span','palm-ui-avatar palm-ui-avatar--sm');node.dataset.shape='circle';
  const fallback=el(document,'span','palm-ui-avatar__fallback');fallback.setAttribute('aria-hidden','true');
  const words=actor.normalize().split(/\s+/),first=Array.from(words[0]??'')[0]??'',last=words.length>1?Array.from(words.at(-1)??'')[0]??'':'';
  const initials=(first+last).toUpperCase();if(initials)fallback.textContent=initials;else fallback.append(glyph(document,'user',16,'palm-ui-avatar__icon'));
  node.append(fallback);
  const source=safeFeedbackHref(document,item.avatar,true);
  if(source){const photo=el(document,'img','palm-ui-avatar__image');photo.alt='';photo.decoding='async';photo.draggable=false;
    const loaded=()=>{photo.dataset.loaded='true';fallback.remove();};const failed=()=>photo.remove();
    photo.addEventListener('load',loaded,{once:true});photo.addEventListener('error',failed,{once:true});node.append(photo);photo.src=source;
    if(photo.complete){if(photo.naturalWidth>0)loaded();else failed();}
  }
  return node;
}
function expandable(item:TimelineEvent){return item.expandable??Boolean(item.details);}
function samePresentation(a:NativeTimelineOptions,b:NativeTimelineOptions){return a.variant===b.variant&&a.labels===b.labels&&a.renderMarker===b.renderMarker&&a.renderTitle===b.renderTitle&&a.renderDescription===b.renderDescription&&a.renderDetails===b.renderDetails;}
function groupItems(options:NativeTimelineOptions){
  assertUniqueItems(options.items);
  return groupTimelineEvents(options.items,{groupByDay:options.groupByDay??options.variant==='feed',locale:options.locale,timeZone:options.timeZone,now:options.now});
}
/** Semantic timeline. Grouping and key toggles use the shared model; only DOM is owned here. */
export function mountTimeline(host:HTMLElement,initial:NativeTimelineOptions):NativeTimelineBinding{
  const document=host.ownerDocument,view=document.defaultView;
  if(!view||!host.isConnected||mounted.has(host))throw new Error('Timeline requires a connected, unbound host');
  let options={...initial},groups=groupItems(options),disposed=false,keys=uniqueKeys(initial.expandedKeys??initial.defaultExpandedKeys??[]);
  let copy={...timelineLabels,...options.labels};
  const store=createStore<NativeTimelineState>(Object.freeze({expandedKeys:keys}));
  const root=el(document,'div','palm-ui-timeline');root.tabIndex=-1;
  const rows=new Map<string,EventView>(),days=new Map<number|null,DayView>(),rowNodes=new WeakMap<Element,EventView>();
  const message=el(document,'div','palm-ui-timeline__message'),more=feedbackButton(document,copy.loadMore,'secondary');
  function makeTitle(item:TimelineEvent,detailsId:string){
    const title=expandable(item)?el(document,'button','palm-ui-timeline__trigger'):el(document,'div','palm-ui-timeline__title');
    const titleContent=el(document,'span');title.append(titleContent);
    if(title.tagName==='BUTTON'){(title as HTMLButtonElement).type='button';title.setAttribute('aria-controls',detailsId);title.append(glyph(document,'chevron',16));}
    return {title,titleContent};
  }
  function createRow(item:TimelineEvent):EventView{
    const node=el(document,'li','palm-ui-timeline__event'),marker=el(document,'div','palm-ui-timeline__marker'),time=el(document,'time','palm-ui-timeline__time');
    marker.setAttribute('aria-hidden','true');
    const body=el(document,'div','palm-ui-timeline__body'),status=el(document,'span','palm-ui-timeline__status'),description=el(document,'div','palm-ui-timeline__description'),details=el(document,'div','palm-ui-timeline__details');
    details.id=feedbackId(document,'timeline-details');const {title,titleContent}=makeTitle(item,details.id);
    node.dataset.eventId=item.id;body.append(title,status,description,details);node.append(marker,time,body);
    const row={node,marker,time,body,title,titleContent,status,description,details,item,expanded:false};
    rowNodes.set(node,row);return row;
  }
  function renderRow(row:EventView,entry:TimelineEntry,expanded:boolean,redraw:boolean){
    const item=entry.item,previous=row.item,changed=previous!==item||redraw,expansionChanged=row.expanded!==expanded;
    row.item=item;row.expanded=expanded;
    if(item.status)row.node.dataset.status=item.status;else delete row.node.dataset.status;
    if(item.status==='current')row.node.setAttribute('aria-current','step');else row.node.removeAttribute('aria-current');
    if(entry.date){row.time.dateTime=entry.date.toISOString();row.time.textContent=entry.time;row.time.hidden=false;}else row.time.hidden=true;
    if((row.title.tagName==='BUTTON')!==expandable(item)){
      const title=makeTitle(item,row.details.id);row.title.replaceWith(title.title);row.title=title.title;row.titleContent=title.titleContent;redraw=true;
    }
    const context={item,expanded,document};
    if(changed||redraw||expansionChanged&&options.renderMarker){
      if(options.renderMarker)feedbackContent(row.marker,options.renderMarker(context));
      else if(options.variant==='feed'&&item.actor)row.marker.replaceChildren(avatar(document,item));
      else if(item.status==='complete')row.marker.replaceChildren(glyph(document,'check',14));
      else if(item.status==='error')row.marker.replaceChildren(glyph(document,'alert',14));
      else if(item.status==='upcoming')row.marker.replaceChildren();
      else row.marker.replaceChildren(glyph(document,'point',14));
    }
    if(changed||redraw||expansionChanged&&options.renderTitle)feedbackContent(row.titleContent,options.renderTitle?.(context),item.title);
    row.status.hidden=!item.status;row.status.textContent=item.status?copy[item.status]:'';
    row.description.hidden=!item.description&&!options.renderDescription;
    if(changed||redraw||expansionChanged&&options.renderDescription)feedbackContent(row.description,options.renderDescription?.(context),item.description??'');
    if(expandable(item)){
      row.title.setAttribute('aria-expanded',String(expanded));
      if(!expanded&&row.details.contains(activeElement(root)))row.title.focus({preventScroll:true});
      row.details.hidden=!expanded;row.details.inert=!expanded;
      if(changed||redraw||expansionChanged&&options.renderDetails)feedbackContent(row.details,options.renderDetails?.(context),item.details??'');
    }else{row.details.hidden=true;row.details.inert=true;row.details.replaceChildren();}
  }
  function render(redraw=false){
    const focused=activeElement(root),owned=focused&&root.contains(focused),oldRow=focused?.closest('.palm-ui-timeline__event'),oldKey=oldRow?rowNodes.get(oldRow)?.item.id:undefined;
    root.dataset.variant=options.variant??'activity';root.dataset.timePosition=options.timePosition??'inline';flag(root,'aria-busy',!!options.loading);
    const selected=new Set(keys),keepRows=new Set<string>(),keepDays=new Set<number|null>();
    let groupIndex=0;
    for(const [key,group] of groups){
      keepDays.add(key);let day=days.get(key);
      if(!day){const node=el(document,'section','palm-ui-timeline__group'),title=el(document,'h3','palm-ui-timeline__day'),list=el(document,'ol','palm-ui-timeline__list');title.id=feedbackId(document,'timeline-day');list.setAttribute('role','list');node.append(title,list);day={node,title,list};days.set(key,day);}
      day.title.hidden=!group.label;day.title.textContent=group.label;flag(day.title,'data-sticky',!!options.stickyDays);
      if(group.label)day.node.setAttribute('aria-labelledby',day.title.id);else day.node.removeAttribute('aria-labelledby');
      const before=root.children[groupIndex++]??null;if(before!==day.node)root.insertBefore(day.node,before);
      group.entries.forEach((entry,index)=>{
        const id=entry.item.id;keepRows.add(id);let row=rows.get(id),created=false;
        if(!row){row=createRow(entry.item);rows.set(id,row);created=true;}
        renderRow(row,entry,selected.has(id),redraw||created);
        const before=day!.list.children[index]??null;if(before!==row.node)day!.list.insertBefore(row.node,before);
      });
    }
    for(const [key,row] of rows)if(!keepRows.has(key)){row.node.remove();rows.delete(key);}
    for(const [key,day] of days)if(!keepDays.has(key)){day.node.remove();days.delete(key);}
    if(options.loading){message.setAttribute('role','status');message.textContent=copy.loading;root.append(message);}
    else if(!options.items.length){message.removeAttribute('role');feedbackContent(message,options.renderEmpty?.(document),copy.empty);root.append(message);}
    else message.remove();
    buttonText(more,copy.loadMore);more.disabled=!!options.loading;
    if(options.hasMore)root.append(more);else more.remove();
    if(owned&&focused instanceof view!.HTMLElement&&activeElement(root)!==focused){
      const current=activeElement(root);
      if(!current||current===document.body||!current.isConnected){
        const target=focused.isConnected&&!focused.closest('[hidden],[inert]')&&!focused.matches(':disabled')?focused:oldKey?rows.get(oldKey)?.title:undefined;
        if(target?.tagName==='BUTTON'||target===focused)target.focus({preventScroll:true});else root.focus({preventScroll:true});
      }
    }
  }
  function setExpandedKeys(next:readonly string[]){
    if(disposed)return;const value=uniqueKeys(next);if(sameKeys(keys,value))return;keys=value;
    render();if(!disposed)store.setSnapshot(Object.freeze({expandedKeys:keys}));
  }
  function click(event:MouseEvent){
    if(disposed||event.defaultPrevented||!(event.target instanceof view!.Element))return;
    if(more.contains(event.target)&&options.hasMore&&!options.loading){options.onLoadMore?.();return;}
    const node=event.target.closest('.palm-ui-timeline__event'),row=node?rowNodes.get(node):undefined;
    if(!row||rows.get(row.item.id)!==row||!expandable(row.item)||!row.title.contains(event.target))return;
    if(event.target.closest('a[href],input,textarea,select,[contenteditable="true"]'))return;
    const proposed=uniqueKeys(toggleTimelineKey(keys,row.item.id));
    if(!options.controlledExpanded){setExpandedKeys(proposed);if(!sameKeys(keys,proposed))return;}
    if(!disposed)options.onExpandedChange?.(proposed);
  }
  try{mounted.add(host);host.append(root);root.addEventListener('click',click);render(true);}
  catch(error){root.removeEventListener('click',click);root.remove();mounted.delete(host);store.destroy();throw error;}
  return {
    element:root,getSnapshot:store.getSnapshot,subscribe:store.subscribe,setExpandedKeys,
    focus(options){if(!disposed)root.focus(options);},
    update(next){if(disposed)return;const candidate={...options,...next},nextGroups=groupItems(candidate),redraw=!samePresentation(options,candidate);
      const nextKeys=Object.hasOwn(next,'expandedKeys')?uniqueKeys(next.expandedKeys??[]):keys,changed=!sameKeys(keys,nextKeys);
      options=candidate;groups=nextGroups;copy={...timelineLabels,...options.labels};if(changed)keys=nextKeys;
      render(redraw);if(changed&&!disposed)store.setSnapshot(Object.freeze({expandedKeys:keys}));
    },
    destroy(){if(disposed)return;disposed=true;root.removeEventListener('click',click);root.remove();rows.clear();days.clear();mounted.delete(host);store.destroy();},
  };
}
