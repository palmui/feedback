import { createStore, type ReadableStore } from '@palmui/core';
import { checklistProgress, toggleChecklistItem } from './model.js';
import type { SetupChecklistItem } from './types.js';
import { feedbackElement as el, feedbackFlag as flag, feedbackGlyph as glyph, feedbackButton, buttonText, feedbackId, activeElement, assertUniqueItems, sameKeys, uniqueKeys, safeFeedbackHref, feedbackProgress, type FeedbackContent } from './dom-helpers.js';

export interface NativeChecklistLabels { close:string; progress:string; optional:string; expand:string; collapse:string }
export const checklistLabels:Readonly<NativeChecklistLabels>=Object.freeze({close:'Закрыть',progress:'Прогресс настройки',optional:'Необязательно',expand:'Развернуть',collapse:'Свернуть'});
export interface NativeSetupChecklistOptions<Icon=unknown> {
  items:readonly SetupChecklistItem<Icon>[];
  title?:string|undefined;
  description?:string|undefined;
  formatProgress?:((done:number,total:number)=>string)|undefined;
  variant?:'card'|'inline'|'floating'|undefined;
  position?:'fixed'|'inline'|undefined;
  collapsible?:boolean|undefined;
  dismissible?:boolean|undefined;
  labels?:Partial<NativeChecklistLabels>|undefined;
  completed?:readonly string[]|undefined;
  dismissed?:boolean|undefined;
  controlledCompleted?:boolean|undefined;
  controlledDismissed?:boolean|undefined;
  renderIcon?:((item:SetupChecklistItem<Icon>,document:Document)=>FeedbackContent)|undefined;
  onCompletedChange?:((keys:readonly string[])=>void)|undefined;
  onDismissedChange?:((dismissed:boolean)=>void)|undefined;
  onAction?:((item:SetupChecklistItem<Icon>)=>void)|undefined;
  onSecondaryAction?:((item:SetupChecklistItem<Icon>)=>void)|undefined;
  onComplete?:(()=>void)|undefined;
}
export interface NativeChecklistState {
  readonly completed:readonly string[];
  readonly completeIds:readonly string[];
  readonly count:number; readonly total:number; readonly complete:boolean;
  readonly dismissed:boolean; readonly collapsed:boolean; readonly expanded:boolean;
  readonly activeTask:string|null;
}
export interface NativeSetupChecklistBinding<Icon=unknown> extends ReadableStore<NativeChecklistState> {
  readonly element:HTMLDivElement;
  setCompleted(keys:readonly string[]):void;
  setDismissed(dismissed:boolean):void;
  open():void;
  close():void;
  update(options:Partial<NativeSetupChecklistOptions<Icon>>):void;
  focus(options?:FocusOptions):void;
  destroy():void;
}
interface TaskView<Icon> {
  node:HTMLLIElement; check:HTMLInputElement; details:HTMLDivElement; body:HTMLDivElement;
  item:SetupChecklistItem<Icon>; trigger:HTMLButtonElement|HTMLDivElement;
}
const mounted=new WeakSet<HTMLElement>();
const hasDetails=(item:SetupChecklistItem)=>Boolean(item.description||item.action||item.secondaryAction);
function sameState(a:NativeChecklistState,b:NativeChecklistState){
  return a.completed===b.completed&&sameKeys(a.completeIds,b.completeIds)&&a.count===b.count&&a.total===b.total&&a.complete===b.complete&&a.dismissed===b.dismissed&&a.collapsed===b.collapsed&&a.expanded===b.expanded&&a.activeTask===b.activeTask;
}
/** Native checklist using the shared required-task model. */
export function mountSetupChecklist<Icon=unknown>(host:HTMLElement,initial:NativeSetupChecklistOptions<Icon>):NativeSetupChecklistBinding<Icon>{
  const document=host.ownerDocument,view=document.defaultView;
  if(!view||!host.isConnected||mounted.has(host))throw new Error('Checklist requires a connected, unbound host');
  assertUniqueItems(initial.items);
  let options={...initial},disposed=false,completed=uniqueKeys(initial.completed??[]),dismissed=!!initial.dismissed,collapsed=false,expanded=false;
  let requested:string|null|undefined;
  let progress=checklistProgress(options.items,completed),copy={...checklistLabels,...options.labels};
  const activeTask=()=>requested===undefined?progress.firstIncomplete??null:requested;
  const snapshot=():NativeChecklistState=>Object.freeze({completed,completeIds:uniqueKeys(progress.completeIds),count:progress.count,total:progress.total,complete:progress.complete,dismissed,collapsed,expanded,activeTask:activeTask()});
  const store=createStore<NativeChecklistState>(snapshot());
  const root=el(document,'div','palm-ui-setup-checklist'),launcher=feedbackButton(document,'','secondary',false);
  launcher.setAttribute('aria-expanded','false');
  const panel=el(document,'section','palm-ui-setup-checklist__panel');panel.tabIndex=-1;
  panel.id=feedbackId(document,'checklist-panel');launcher.setAttribute('aria-controls',panel.id);
  const header=el(document,'header','palm-ui-feedback-heading'),copyBox=el(document,'div'),title=el(document,'h2'),description=el(document,'p','palm-ui-setup-checklist__description');
  const actions=el(document,'div','palm-ui-feedback-actions'),collapse=el(document,'button','palm-ui-dialog__close'),closeButton=el(document,'button','palm-ui-dialog__close');
  collapse.type='button';closeButton.type='button';collapse.append(glyph(document,'chevron',16,'palm-ui-setup-checklist__chevron'));closeButton.append(glyph(document,'close',17));actions.append(collapse,closeButton);copyBox.append(title,description);header.append(copyBox,actions);
  const progressRow=el(document,'div','palm-ui-setup-checklist__progress'),bar=feedbackProgress(document),fraction=el(document,'small');progressRow.append(bar.element,fraction);
  const list=el(document,'ul','palm-ui-setup-checklist__list');list.id=feedbackId(document,'checklist-list');collapse.setAttribute('aria-controls',list.id);
  panel.append(header,progressRow,list);root.append(launcher,panel);
  const rows=new Map<string,TaskView<Icon>>(),rowNodes=new WeakMap<Element,TaskView<Icon>>();
  function makeTrigger(item:SetupChecklistItem<Icon>,detailsId:string):HTMLButtonElement|HTMLDivElement{
    const trigger=hasDetails(item)?el(document,'button','palm-ui-setup-checklist__trigger'):el(document,'div','palm-ui-setup-checklist__static');
    if(trigger.tagName==='BUTTON'){(trigger as HTMLButtonElement).type='button';trigger.setAttribute('aria-controls',detailsId);}return trigger;
  }
  function newRow(item:SetupChecklistItem<Icon>):TaskView<Icon>{
    const node=el(document,'li');node.dataset.taskId=item.id;
    const row=el(document,'div','palm-ui-setup-checklist__row'),label=el(document,'label','palm-ui-setup-checklist__check'),check=el(document,'input');
    check.type='checkbox';check.setAttribute('form',feedbackId(document,'checklist-detached-form'));
    const mark=el(document,'span');mark.setAttribute('aria-hidden','true');mark.append(glyph(document,'check',14));label.append(check,mark);
    const details=el(document,'div','palm-ui-setup-checklist__details'),clip=el(document,'div','palm-ui-setup-checklist__clip'),body=el(document,'div','palm-ui-setup-checklist__body');
    details.id=feedbackId(document,'checklist-task');clip.append(body);details.append(clip);
    const trigger=makeTrigger(item,details.id);row.append(label,trigger);node.append(row,details);
    const result={node,check,details,body,item,trigger};rowNodes.set(node,result);return result;
  }
  function actionControl(item:SetupChecklistItem<Icon>,kind:'action'|'secondaryAction'){
    const action=item[kind];if(!action)return undefined;
    const variant=kind==='action'?'primary':'ghost',href=safeFeedbackHref(document,action.href);
    const button=href?el(document,'a','palm-ui-button palm-ui-button--'+variant+' palm-ui-button--sm',action.label):feedbackButton(document,action.label,variant);
    if(href)(button as HTMLAnchorElement).setAttribute('href',href);
    button.dataset.checklistAction=kind;return button;
  }
  function content(row:TaskView<Icon>,item:SetupChecklistItem<Icon>){
    if((row.trigger.tagName==='BUTTON')!==hasDetails(item)){const next=makeTrigger(item,row.details.id);row.trigger.replaceWith(next);row.trigger=next;}
    row.trigger.replaceChildren();
    const icon=options.renderIcon?.(item,document);
    if(typeof icon==='string'){const span=el(document,'span','',icon);span.setAttribute('aria-hidden','true');row.trigger.append(span);}
    else if(icon&&icon.ownerDocument===document&&!icon.isConnected&&!icon.contains(row.trigger)&&[1,3,11].includes(icon.nodeType))row.trigger.append(icon);
    row.trigger.append(el(document,'span','palm-ui-setup-checklist__title',item.title));
    if(item.optional)row.trigger.append(el(document,'small','palm-ui-setup-checklist__optional',copy.optional));
    if(hasDetails(item))row.trigger.append(glyph(document,'chevron',15,'palm-ui-setup-checklist__chevron'));
    row.body.replaceChildren();
    if(item.description)row.body.append(el(document,'p','palm-ui-setup-checklist__description',item.description));
    if(item.action||item.secondaryAction){const box=el(document,'div','palm-ui-setup-checklist__actions');for(const kind of ['action','secondaryAction'] as const){const action=actionControl(item,kind);if(action)box.append(action);}row.body.append(box);}
  }
  function focusPanel(opts?:FocusOptions){if(!disposed&&!dismissed)(launcher.hidden?panel:launcher).focus(opts);}
  function render(redraw=false){
    const focus=activeElement(root),owned=focus&&root.contains(focus),oldRow=focus?.closest('[data-task-id]'),oldKey=oldRow?rowNodes.get(oldRow)?.item.id:undefined;
    const variant=options.variant??'card',floating=variant==='floating',active=activeTask(),headingTitle=options.title??'Начало работы';
    root.dataset.variant=variant;root.dataset.position=options.position??'fixed';root.hidden=dismissed;
    launcher.hidden=!floating||expanded;panel.hidden=floating&&!expanded;
    panel.setAttribute('aria-label',headingTitle);buttonText(launcher,headingTitle);title.textContent=headingTitle;
    description.hidden=!options.description;description.textContent=options.description??'';
    collapse.hidden=options.collapsible===false;collapse.setAttribute('aria-expanded',String(!collapsed||options.collapsible===false));
    collapse.setAttribute('aria-label',collapsed?copy.expand:copy.collapse);
    closeButton.hidden=options.dismissible===false&&!floating;closeButton.setAttribute('aria-label',copy.close);
    progressRow.hidden=!progress.total;bar.update(progress.count,progress.total,copy.progress);
    fraction.textContent=options.formatProgress?.(progress.count,progress.total)??progress.count+' / '+progress.total;
    list.hidden=collapsed&&options.collapsible!==false;
    const keep=new Set<string>();
    options.items.forEach((item,index)=>{
      keep.add(item.id);let row=rows.get(item.id);
      if(!row){row=newRow(item);rows.set(item.id,row);content(row,item);}
      else if(redraw||row.item!==item)content(row,item);
      row.item=item;const done=progress.completeIds.has(item.id),open=active===item.id&&hasDetails(item);
      flag(row.node,'data-completed',done);flag(row.node,'data-active',open);
      row.check.setAttribute('aria-label',item.title);row.check.disabled=!!item.done;row.check.checked=done;
      if(row.trigger.tagName==='BUTTON')row.trigger.setAttribute('aria-expanded',String(open));
      if(!open&&row.details.contains(activeElement(root)))row.trigger.focus({preventScroll:true});
      row.details.hidden=!hasDetails(item);row.details.inert=!open;flag(row.details,'aria-hidden',!open);
      const before=list.children[index]??null;if(before!==row.node)list.insertBefore(row.node,before);
    });
    for(const [key,row] of rows)if(!keep.has(key)){row.node.remove();rows.delete(key);}
    if(owned&&focus instanceof view!.HTMLElement&&!dismissed&&activeElement(root)!==focus){
      const now=activeElement(root);
      if(!now||now===document.body||!now.isConnected){
        const row=oldKey?rows.get(oldKey):undefined;
        const candidate=focus.isConnected&&!focus.closest('[hidden],[inert]')&&!focus.matches(':disabled')?focus:row?.trigger.tagName==='BUTTON'?row.trigger:row?.check;
        if(candidate&&!candidate.closest('[hidden],[inert]')&&!candidate.matches(':disabled'))candidate.focus({preventScroll:true});else focusPanel({preventScroll:true});
      }
    }
  }
  function publish(){if(!disposed){const next=snapshot();if(!sameState(store.getSnapshot(),next))store.setSnapshot(next);}}
  function refresh(previous=progress){
    progress=checklistProgress(options.items,completed);
    if(requested&&(!options.items.some(item=>item.id===requested&&hasDetails(item))||progress.completeIds.has(requested)&&!previous.completeIds.has(requested)))requested=undefined;
  }
  function setCompleted(next:readonly string[]){
    if(disposed)return;const value=uniqueKeys(next);if(sameKeys(value,completed)){render();return;}
    completed=value;refresh();render();publish();
  }
  function setDismissed(value:boolean){if(disposed||dismissed===value)return;dismissed=value;if(value)expanded=false;render();publish();}
  function open(){if(disposed||dismissed||options.variant!=='floating'||expanded)return;expanded=true;render();publish();focusPanel({preventScroll:true});}
  function close(){if(disposed||options.variant!=='floating'||!expanded)return;expanded=false;render();publish();focusPanel({preventScroll:true});}
  function proposeDismiss(){
    if(options.variant==='floating'){close();return;}
    if(options.dismissible===false||dismissed)return;
    if(!options.controlledDismissed){setDismissed(true);if(!dismissed)return;}
    if(!disposed)options.onDismissedChange?.(true);
  }
  function targetRow(target:Element){const node=target.closest('[data-task-id]');return node?rowNodes.get(node):undefined;}
  function click(event:MouseEvent){
    if(disposed||dismissed||event.defaultPrevented||!(event.target instanceof view!.Element))return;
    if(launcher.contains(event.target)&&!launcher.hidden){open();return;}
    if(collapse.contains(event.target)&&!collapse.hidden){collapsed=!collapsed;render();publish();return;}
    if(closeButton.contains(event.target)&&!closeButton.hidden){proposeDismiss();return;}
    const row=targetRow(event.target);if(!row||rows.get(row.item.id)!==row)return;
    if(row.trigger.tagName==='BUTTON'&&row.trigger.contains(event.target)){requested=activeTask()===row.item.id?null:row.item.id;render();publish();return;}
    const action=event.target.closest<HTMLElement>('[data-checklist-action]');
    if(action&&row.details.contains(action)&&!row.details.inert){
      if(action.dataset.checklistAction==='action')options.onAction?.(row.item);
      else if(action.dataset.checklistAction==='secondaryAction')options.onSecondaryAction?.(row.item);
    }
  }
  function change(event:Event){
    if(disposed||dismissed||event.defaultPrevented||!(event.target instanceof view!.HTMLInputElement))return;
    const row=targetRow(event.target);if(!row||rows.get(row.item.id)!==row||row.check!==event.target||row.check.matches(':disabled'))return;
    const previous=progress,proposed=uniqueKeys(toggleChecklistItem(completed,row.item.id,row.check.checked));
    if(!options.controlledCompleted){setCompleted(proposed);if(disposed||!sameKeys(completed,proposed))return;}
    try{if(!disposed)options.onCompletedChange?.(proposed);}
    finally{if(!disposed){render();if(!disposed&&sameKeys(completed,proposed)&&previous.count<previous.total&&progress.total>0&&progress.complete)options.onComplete?.();}}
  }
  function keydown(event:KeyboardEvent){
    if(disposed||dismissed||event.defaultPrevented||event.isComposing)return;
    if(event.key==='Escape'&&options.variant==='floating'&&expanded){event.preventDefault();event.stopPropagation();close();return;}
    if(event.altKey||event.ctrlKey||event.metaKey||!(event.target instanceof view!.HTMLButtonElement)||!event.target.matches('.palm-ui-setup-checklist__trigger'))return;
    const buttons=[...list.querySelectorAll<HTMLButtonElement>('.palm-ui-setup-checklist__trigger')],index=buttons.indexOf(event.target);if(index<0)return;
    const moves:Record<string,number>={ArrowUp:index-1,ArrowDown:index+1,Home:0,End:buttons.length-1};
    const next=Object.hasOwn(moves,event.key)?moves[event.key]:undefined;if(next===undefined||!buttons.length)return;
    event.preventDefault();buttons[(next+buttons.length)%buttons.length]?.focus();
  }
  try{mounted.add(host);host.append(root);root.addEventListener('click',click);root.addEventListener('change',change);root.addEventListener('keydown',keydown);render(true);}
  catch(error){root.removeEventListener('click',click);root.removeEventListener('change',change);root.removeEventListener('keydown',keydown);root.remove();mounted.delete(host);store.destroy();throw error;}
  return {
    element:root,getSnapshot:store.getSnapshot,subscribe:store.subscribe,setCompleted,setDismissed,open,close,focus:focusPanel,
    update(next){
      if(disposed)return;const candidate={...options,...next};assertUniqueItems(candidate.items);
      const redraw=candidate.labels!==options.labels||candidate.renderIcon!==options.renderIcon,variantChanged=candidate.variant!==options.variant;
      options=candidate;copy={...checklistLabels,...options.labels};
      if(Object.hasOwn(next,'completed')){const value=uniqueKeys(next.completed??[]);if(!sameKeys(completed,value))completed=value;}
      if(Object.hasOwn(next,'dismissed'))dismissed=!!next.dismissed;
      if(variantChanged||dismissed)expanded=false;if(options.collapsible===false)collapsed=false;
      refresh();render(redraw);publish();
    },
    destroy(){if(disposed)return;disposed=true;root.removeEventListener('click',click);root.removeEventListener('change',change);root.removeEventListener('keydown',keydown);root.remove();rows.clear();mounted.delete(host);store.destroy();},
  };
}
