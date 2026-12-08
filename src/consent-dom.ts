import { createStore, createCleanupScope, type ReadableStore } from '@palmui/core';
import { mountDialog, type DialogBinding } from '@palmui/modal';
import { normalizeConsentSelection, parseConsentSelection, serializeConsentSelection, sameConsentCategories, sameConsentSelection } from './model.js';
import { consentLabels, type ConsentLabels } from './labels.js';
import type { ConsentCategory, ConsentSelection } from './types.js';
import { feedbackElement as el, feedbackGlyph as glyph, feedbackButton, buttonText, feedbackId, assertUniqueItems, uniqueKeys, sameKeys, safeFeedbackHref, activeElement } from './dom-helpers.js';

export interface ConsentStorage { getItem(key:string):string|null; setItem(key:string,value:string):void }
export interface NativeCookieConsentOptions {
  categories:readonly ConsentCategory[];
  selection?:ConsentSelection|null|undefined;
  settings?:boolean|undefined;
  variant?:'bar'|'card'|undefined;
  position?:'fixed'|'inline'|undefined;
  policyHref?:string|undefined;
  storageKey?:string|undefined;
  storage?:ConsentStorage|undefined;
  version?:number|string|undefined;
  labels?:Partial<ConsentLabels>|undefined;
  controlledSelection?:boolean|undefined;
  controlledSettings?:boolean|undefined;
  onChange?:((selection:ConsentSelection)=>void)|undefined;
  onSettingsChange?:((open:boolean)=>void)|undefined;
  onDecide?:((selection:ConsentSelection)=>void)|undefined;
}
export interface NativeConsentState {
  readonly selection:ConsentSelection|null;
  readonly draft:ConsentSelection;
  readonly settings:boolean;
}
export interface NativeCookieConsentBinding extends ReadableStore<NativeConsentState> {
  readonly element:HTMLElement;
  readonly dialog:HTMLDialogElement;
  setSelection(selection:ConsentSelection|null):void;
  openSettings():void;
  closeSettings():void;
  update(options:Partial<NativeCookieConsentOptions>):void;
  focus():void;
  destroy():void;
}
interface CategoryView { row:HTMLLIElement; input:HTMLInputElement; label:HTMLSpanElement; description:HTMLParagraphElement }
const mounted=new WeakSet<HTMLElement>();
function readStored(view:Window,options:NativeCookieConsentOptions):ConsentSelection|null {
  if(!options.storageKey)return null;
  try {return parseConsentSelection((options.storage??view.localStorage).getItem(options.storageKey),options.version??1,options.categories);}
  catch{return null;}
}
function persist(view:Window,options:NativeCookieConsentOptions,selection:ConsentSelection){
  if(!options.storageKey)return;
  try{(options.storage??view.localStorage).setItem(options.storageKey,serializeConsentSelection(options.version??1,selection));}catch{/* Optional persistence. */}
}
/** Consent only records the user's selection. The application owns policy and enforcement. */
export function mountCookieConsent(host:HTMLElement,initial:NativeCookieConsentOptions):NativeCookieConsentBinding {
  const document=host.ownerDocument,view=document.defaultView;
  if(!view||!host.isConnected||mounted.has(host))throw new Error('Cookie consent requires a connected, unbound host');
  assertUniqueItems(initial.categories);
  const scope=createCleanupScope();
  let options={...initial},disposed=false,settings=false;
  const normalize=(value:ConsentSelection|null|undefined)=>value==null?null:uniqueKeys(normalizeConsentSelection(options.categories,value));
  let selection=normalize(initial.selection??(!initial.controlledSelection?readStored(view,options):null));
  let draft=uniqueKeys(normalizeConsentSelection(options.categories,selection??[]));
  let copy={...consentLabels,...options.labels};
  const snapshot=():NativeConsentState=>Object.freeze({selection,draft,settings});
  const store=createStore<NativeConsentState>(snapshot());
  const banner=el(document,'section','palm-ui-cookie-consent'),bannerCopy=el(document,'div','palm-ui-cookie-consent__copy'),textBox=el(document,'div'),title=el(document,'h2'),description=el(document,'p');
  const descriptionText=document.createTextNode(''),policy=el(document,'a');
  description.append(descriptionText,policy);textBox.append(title,description);bannerCopy.append(glyph(document,'cookie',22),textBox);
  const actions=el(document,'div','palm-ui-feedback-actions'),configure=feedbackButton(document,copy.settings,'ghost'),accept=feedbackButton(document,copy.accept);actions.append(configure,accept);banner.append(bannerCopy,actions);
  const dialog=el(document,'dialog','palm-ui-dialog palm-ui-cookie-consent__settings'),panel=el(document,'section','palm-ui-dialog__panel'),header=el(document,'header','palm-ui-dialog__header'),heading=el(document,'h2','palm-ui-dialog__title'),close=el(document,'button','palm-ui-dialog__close');
  heading.id=feedbackId(document,'consent-title');dialog.setAttribute('aria-labelledby',heading.id);close.type='button';close.dataset.modalClose='';close.append(glyph(document,'close',18));header.append(heading,close);
  const body=el(document,'div','palm-ui-dialog__body'),intro=el(document,'p','palm-ui-dialog__description'),list=el(document,'ul','palm-ui-cookie-consent__categories');
  intro.id=feedbackId(document,'consent-description');dialog.setAttribute('aria-describedby',intro.id);body.append(intro,list);
  const footer=el(document,'footer','palm-ui-dialog__footer'),save=feedbackButton(document,copy.save);footer.append(save);panel.append(header,body,footer);dialog.append(panel);
  const rows=new Map<string,CategoryView>(),inputIds=new WeakMap<HTMLInputElement,string>();
  const detachedForm=feedbackId(document,'consent-detached-form');
  let modal:DialogBinding|undefined;
  function setText(node:HTMLElement,text:string){if(node.textContent!==text)node.textContent=text;}
  function createCategory(category:ConsentCategory):CategoryView {
    const row=el(document,'li'),control=el(document,'label','palm-ui-switch palm-ui-cookie-consent__category-switch'),input=el(document,'input','palm-ui-switch__input'),label=el(document,'span'),description=el(document,'p');
    input.type='checkbox';input.setAttribute('role','switch');input.setAttribute('form',detachedForm);
    inputIds.set(input,category.id);description.id=feedbackId(document,'consent-category-description');
    control.append(input,label);row.append(control,description);return {row,input,label,description};
  }
  function render(){
    banner.dataset.variant=options.variant??'bar';banner.dataset.position=options.position??'fixed';banner.hidden=selection!==null;
    banner.setAttribute('aria-label',copy.title);setText(title,copy.title);setText(heading,copy.title);setText(intro,copy.description);
    const href=safeFeedbackHref(document,options.policyHref);descriptionText.data=copy.description+(href?' ':'');
    if(href){policy.hidden=false;policy.setAttribute('href',href);setText(policy,copy.policy);}else{policy.hidden=true;policy.removeAttribute('href');}
    buttonText(configure,copy.settings);buttonText(accept,copy.accept);buttonText(save,copy.save);close.setAttribute('aria-label',copy.close);
    configure.setAttribute('aria-expanded',String(settings));configure.setAttribute('aria-haspopup','dialog');configure.setAttribute('aria-controls',dialog.id);
    const selected=new Set(draft),keep=new Set<string>(),focus=activeElement(dialog);
    options.categories.forEach((category,index)=>{
      keep.add(category.id);let row=rows.get(category.id);if(!row){row=createCategory(category);rows.set(category.id,row);}
      row.input.checked=!!category.required||selected.has(category.id);row.input.disabled=!!category.required;
      setText(row.label,category.label);setText(row.description,category.description??'');row.description.hidden=!category.description;
      if(category.description)row.input.setAttribute('aria-describedby',row.description.id);else row.input.removeAttribute('aria-describedby');
      const before=list.children[index]??null;if(before!==row.row)list.insertBefore(row.row,before);
    });
    for(const [id,row] of rows)if(!keep.has(id)){row.row.remove();rows.delete(id);}
    if(settings&&focus instanceof view!.HTMLElement&&(!focus.isConnected||focus.matches(':disabled'))&&(!activeElement(dialog)||activeElement(dialog)===document.body||activeElement(dialog)===focus))save.focus({preventScroll:true});
  }
  function publish(){if(!disposed){const previous=store.getSnapshot();if(!sameConsentSelection(previous.selection,selection)||!sameKeys(previous.draft,draft)||previous.settings!==settings)store.setSnapshot(snapshot());}}
  function resetDraft(){draft=uniqueKeys(normalizeConsentSelection(options.categories,selection??[]));}
  function setSelection(value:ConsentSelection|null){
    if(disposed)return;const next=normalize(value);if(sameConsentSelection(selection,next))return;
    selection=next;resetDraft();render();publish();
  }
  function setSettings(open:boolean){
    if(disposed||open===settings)return;
    settings=open;resetDraft();render();if(disposed||settings!==open)return;modal?.controller.setOpen(open);publish();
  }
  function requestSettings(open:boolean){
    if(disposed||settings===open)return !disposed;
    if(!options.controlledSettings){setSettings(open);if(settings!==open)return false;}
    if(!disposed)options.onSettingsChange?.(open);
    return !disposed&&settings===open;
  }
  function decide(all:boolean){
    if(disposed||all&&selection!==null||!all&&!settings)return;
    const policy=options;
    const value=uniqueKeys(normalizeConsentSelection(policy.categories,all?policy.categories.map(category=>category.id):draft));
    const accepted=()=>!disposed&&selection!==null&&sameKeys(selection,value)&&options.version===policy.version&&options.storageKey===policy.storageKey&&options.storage===policy.storage&&sameConsentCategories(options.categories,policy.categories);
    if(!options.controlledSelection){setSelection(value);if(!accepted())return;}
    if(!disposed)options.onChange?.(value);
    // Controlled proposals are persisted only if the owner accepts the exact normalized choice.
    if(!accepted())return;
    persist(view!,policy,value);
    if(!accepted())return;
    requestSettings(false);
    if(accepted())options.onDecide?.(value);
  }
  function change(event:Event){
    const input=event.target;
    if(disposed||!settings||event.defaultPrevented||!(input instanceof view!.HTMLInputElement))return;
    const id=inputIds.get(input),category=options.categories.find(item=>item.id===id);
    if(!category||rows.get(category.id)?.input!==input||category.required||input.matches(':disabled'))return;
    const next=new Set(draft);if(input.checked)next.add(category.id);else next.delete(category.id);
    draft=uniqueKeys(normalizeConsentSelection(options.categories,next));render();publish();
  }
  function listen<K extends keyof HTMLElementEventMap>(node:HTMLElement,type:K,fn:(event:HTMLElementEventMap[K])=>void){
    node.addEventListener(type,fn);scope.add(()=>node.removeEventListener(type,fn));
  }
  try{
    mounted.add(host);scope.add(()=>mounted.delete(host));scope.add(store.destroy);
    dialog.id=feedbackId(document,'consent-dialog');host.append(banner,dialog);scope.add(()=>{banner.remove();dialog.remove();rows.clear();});
    modal=mountDialog(dialog,{panel,initialOpen:false,onOpenChange:open=>requestSettings(open),onForcedClose:()=>{
      if(disposed||!settings)return;settings=false;resetDraft();render();publish();if(!disposed&&!settings)options.onSettingsChange?.(false);
    }});scope.add(()=>modal?.destroy());
    listen(configure,'click',event=>{if(!event.defaultPrevented)requestSettings(true);});listen(accept,'click',event=>{if(!event.defaultPrevented)decide(true);});listen(save,'click',event=>{if(!event.defaultPrevented)decide(false);});listen(list,'change',change);
    render();if(initial.settings)setSettings(true);
  }catch(error){scope.dispose();throw error;}
  return {
    element:banner,dialog,getSnapshot:store.getSnapshot,subscribe:store.subscribe,setSelection,
    openSettings(){setSettings(true);},closeSettings(){setSettings(false);},
    focus(){if(disposed)return;if(settings)modal?.controller.focus();else if(!banner.hidden)configure.focus({preventScroll:true});},
    update(next){
      if(disposed)return;const previous=options,candidate={...options,...next};assertUniqueItems(candidate.categories);
      const policyChanged=candidate.storageKey!==previous.storageKey||candidate.version!==previous.version||candidate.storage!==previous.storage;
      const categoriesChanged=!sameConsentCategories(candidate.categories,previous.categories);
      options=candidate;copy={...consentLabels,...options.labels};
      const supplied=Object.hasOwn(next,'selection');
      if(supplied)selection=normalize(next.selection);
      else if(policyChanged&&!options.controlledSelection)selection=normalize(readStored(view!,options));
      else if(categoriesChanged)selection=normalize(selection);
      if(supplied||policyChanged||categoriesChanged)resetDraft();
      const open=Object.hasOwn(next,'settings')?Boolean(next.settings):settings;
      if(open!==settings){settings=open;resetDraft();}
      render();modal?.controller.setOpen(settings);publish();
    },
    destroy(){if(disposed)return;disposed=true;scope.dispose();},
  };
}
