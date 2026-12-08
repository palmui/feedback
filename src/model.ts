import type { ConsentCategory, ConsentSelection, SetupChecklistItem, FeedbackRect, FeedbackSizeRect } from './types.js';

/** Semantic policy equality also accepts immutable copies created by reactive parents. */
export function sameConsentCategories(a:readonly ConsentCategory[],b:readonly ConsentCategory[]):boolean{
  return a===b||a.length===b.length&&a.every((item,i)=>{
    const other=b[i];
    return !!other&&item.id===other.id&&item.label===other.label&&(item.description??'')===(other.description??'')&&!!item.required===!!other.required;
  });
}
export function sameConsentSelection(a:ConsentSelection|null,b:ConsentSelection|null):boolean{
  return a===b||a!==null&&b!==null&&a.length===b.length&&a.every((id,i)=>id===b[i]);
}

/** Normalize against the current policy, always keeping required categories. */
export function normalizeConsentSelection(categories:readonly ConsentCategory[], ids:Iterable<string>):ConsentSelection {
  const selected=new Set(ids),seen=new Set<string>(),required=new Set(categories.filter(item=>item.required).map(item=>item.id));
  const result:string[]=[];
  for(const category of categories){if(seen.has(category.id))continue;seen.add(category.id);if(required.has(category.id)||selected.has(category.id))result.push(category.id);}
  return result;
}
export function parseConsentSelection(text:string|null,version:number|string,categories:readonly ConsentCategory[]):ConsentSelection|null{
  if(text===null)return null;
  try{
    const saved=JSON.parse(text) as {version?:unknown;value?:unknown}|null;
    if(!saved||saved.version!==version||!Array.isArray(saved.value)||!saved.value.every(item=>typeof item==='string'))return null;
    return normalizeConsentSelection(categories,saved.value);
  }catch{return null;}
}
export function serializeConsentSelection(version:number|string,value:ConsentSelection):string{
  return JSON.stringify({version,value:[...new Set(value)]});
}

export function checklistProgress(items:readonly SetupChecklistItem[],completed:Iterable<string>){
  const completeIds=new Set([...completed,...items.filter(item=>item.done).map(item=>item.id)]);
  const required=new Set(items.filter(item=>!item.optional).map(item=>item.id));
  let count=0;for(const id of required)if(completeIds.has(id))count++;
  const firstIncomplete=items.find(item=>(item.description||item.action||item.secondaryAction)&&!completeIds.has(item.id))?.id;
  return {completeIds,count,total:required.size,firstIncomplete,complete:count===required.size};
}
export function toggleChecklistItem(completed:Iterable<string>,id:string,checked:boolean):string[]{
  const next=new Set(completed);if(checked)next.add(id);else next.delete(id);return [...next];
}
export function toggleTimelineKey(expanded:Iterable<string>,id:string):string[]{
  const next=new Set(expanded);if(next.has(id))next.delete(id);else next.add(id);return [...next];
}

export function tourIndex(step:number,count:number):number{
  const total=Number.isFinite(count)?Math.max(0,Math.floor(count)):0;
  if(!total)return -1;
  return Math.min(total-1,Math.max(0,Number.isFinite(step)?Math.trunc(step):0));
}
export function tourPadding(padding:number):number{return Number.isFinite(padding)?Math.min(48,Math.max(0,padding)):8;}
export function tourPosition(target:FeedbackRect,card:FeedbackSizeRect,viewport:FeedbackRect,padding=8):{x:number;y:number}|undefined{
  const values=[target.left,target.top,target.width,target.height,card.width,card.height,viewport.left,viewport.top,viewport.width,viewport.height];
  if(!values.every(Number.isFinite)||target.width<=0||target.height<=0||card.width<0||card.height<0||viewport.width<=0||viewport.height<=0)return undefined;
  const right=target.left+target.width,bottom=target.top+target.height,vr=viewport.left+viewport.width,vb=viewport.top+viewport.height;
  if(bottom<=viewport.top||target.top>=vb||right<=viewport.left||target.left>=vr)return undefined;
  const margin=Math.min(12,viewport.width/2,viewport.height/2),gap=tourPadding(padding)+12;
  const below=bottom+gap,above=target.top-card.height-gap;
  const y=below+card.height<=vb-margin||above<viewport.top+margin?below:above;
  const clamp=(value:number,min:number,max:number)=>Math.max(min,Math.min(value,max));
  return {x:clamp(target.left,viewport.left+margin,vr-card.width-margin),y:clamp(y,viewport.top+margin,vb-card.height-margin)};
}

export function notificationCount(count:number,max=99):{unread:number;limit:number;badge:string}{
  const unread=Number.isFinite(count)?Math.max(0,Math.floor(count)):0;
  const limit=Number.isFinite(max)?Math.max(1,Math.floor(max)):99;
  return {unread,limit,badge:unread>limit?String(limit)+'+':String(unread)};
}

/** Accept navigable web/contact links and, for media only, object URLs.
 * The default base supports relative links during SSR; browsers pass their actual base URI.
 * Return the original string so relative navigation remains relative. */
export function resolveFeedbackHref(href:string|undefined,baseURL='https://palm.invalid/',media=false):string|undefined {
  if(!href||!href.trim())return undefined;
  try {
    const url=new URL(href,baseURL);
    return (media?['https:','http:','blob:']:['https:','http:','mailto:','tel:']).includes(url.protocol)?href:undefined;
  }catch{return undefined;}
}
