import { resolveFeedbackHref } from './model.js';
/** Internal DOM primitives used by the independent feedback renderers. */
export function feedbackElement<K extends keyof HTMLElementTagNameMap>(document:Document,tag:K,cls='',value?:string):HTMLElementTagNameMap[K] {
  const node=document.createElement(tag);node.className=cls;if(value!==undefined)node.textContent=value;return node;
}
export function feedbackAttribute(node:Element,name:string,value:string|null):void {
  if(node.getAttribute(name)===value)return;
  if(value===null)node.removeAttribute(name);else node.setAttribute(name,value);
}
export function feedbackStyle(node:HTMLElement,name:string,value:string|null):void {
  if(node.style.getPropertyValue(name)===(value??''))return;
  if(value===null)node.style.removeProperty(name);else node.style.setProperty(name,value);
}
export function feedbackFlag(node:Element,attribute:string,value:boolean):void {
  feedbackAttribute(node,attribute,value?'true':null);
}
// Tabler outline geometry (MIT); see THIRD_PARTY_NOTICES.md.
const paths={
  check:['M5 12l5 5l10 -10'],
  chevron:['M6 9l6 6l6 -6'],
  close:['M18 6l-12 12','M6 6l12 12'],
  alert:['M3 12a9 9 0 1 0 18 0a9 9 0 0 0 -18 0','M12 8l0 4','M12 16l.01 0'],
  user:['M8 7a4 4 0 1 0 8 0a4 4 0 0 0 -8 0','M6 21v-2a4 4 0 0 1 4 -4h4a4 4 0 0 1 4 4v2'],
  cookie:["M8 13v.01","M12 17v.01","M12 12v.01","M16 14v.01","M11 8v.01","M13.148 3.476l2.667 1.104a4 4 0 0 0 4.656 6.14l.053 .132a3 3 0 0 1 0 2.296q -.745 1.18 -1.024 1.852q -.283 .684 -.66 2.216a3 3 0 0 1 -1.624 1.623q -1.572 .394 -2.216 .661q -.712 .295 -1.852 1.024a3 3 0 0 1 -2.296 0q -1.203 -.754 -1.852 -1.024q -.707 -.292 -2.216 -.66a3 3 0 0 1 -1.623 -1.624q -.397 -1.577 -.661 -2.216q -.298 -.718 -1.024 -1.852a3 3 0 0 1 0 -2.296q .719 -1.116 1.024 -1.852q .257 -.62 .66 -2.216a3 3 0 0 1 1.624 -1.623q 1.547 -.384 2.216 -.661q .687 -.285 1.852 -1.024a3 3 0 0 1 2.296 0"],
  point:['M12 7a5 5 0 1 1 -4.995 5.217l-.005 -.217l.005 -.217a5 5 0 0 1 4.995 -4.783z'],
} as const;
export type FeedbackGlyph=keyof typeof paths;
export function feedbackGlyph(document:Document,name:FeedbackGlyph,size:number,cls=''):SVGSVGElement {
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
  svg.setAttribute('class',cls);svg.setAttribute('viewBox','0 0 24 24');
  svg.setAttribute('width',String(size));svg.setAttribute('height',String(size));
  svg.setAttribute('fill','none');svg.setAttribute('stroke','currentColor');svg.setAttribute('stroke-width','2');
  svg.setAttribute('stroke-linecap','round');svg.setAttribute('stroke-linejoin','round');svg.setAttribute('aria-hidden','true');svg.setAttribute('focusable','false');
  if(name==='point'){svg.setAttribute('fill','currentColor');svg.setAttribute('stroke','none');}
  for(const data of paths[name]){const path=document.createElementNS(ns,'path');path.setAttribute('d',data);svg.append(path);}
  return svg;
}
export function feedbackButton(document:Document,label:string,variant='primary',small=true):HTMLButtonElement {
  const button=feedbackElement(document,'button','palm-ui-button palm-ui-button--'+variant+(small?' palm-ui-button--sm':''));
  button.type='button';button.append(feedbackElement(document,'span','palm-ui-button__content',label));return button;
}
export function buttonText(button:HTMLButtonElement,label:string):void {const content=button.querySelector('.palm-ui-button__content');if(content&&content.textContent!==label)content.textContent=label;}
let sequence=0;
export function feedbackId(document:Document,prefix:string):string {
  let id:string;do{id='palm-ui-'+prefix+'-'+ ++sequence;}while(document.getElementById(id));return id;
}
export function activeElement(node:HTMLElement):Element|null {return (node.getRootNode() as Document|ShadowRoot).activeElement??null;}
export function sameKeys(a:readonly string[],b:readonly string[]):boolean {return a.length===b.length&&a.every((key,index)=>key===b[index]);}
export function uniqueKeys(keys:Iterable<string>):readonly string[] {return Object.freeze([...new Set(keys)]);}
export function assertUniqueItems(items:readonly {id:string}[]):void {
  const keys=new Set<string>();for(const item of items){if(typeof item.id!=='string'||keys.has(item.id))throw new TypeError('Invalid or duplicate feedback item ID: '+String(item.id));keys.add(item.id);}
}
export type FeedbackContent=string|Node|null|undefined;
/** Text is literal; caller content must be new detached nodes from the same document. */
export function feedbackContent(target:HTMLElement,value:FeedbackContent,fallback=''):void {
  if(typeof value==='string'){if(target.textContent!==value||target.childElementCount)target.textContent=value;return;}
  if(value&&value.ownerDocument===target.ownerDocument&&!value.isConnected&&!value.contains(target)&&[1,3,11].includes(value.nodeType)){target.replaceChildren(value);return;}
  if(target.textContent!==fallback||target.childElementCount)target.textContent=fallback;
}
export function safeFeedbackHref(document:Document,href:string|undefined,media=false):string|undefined {
  return resolveFeedbackHref(href,document.baseURI,media);
}
export function feedbackProgress(document:Document,tone='current'){
  const element=feedbackElement(document,'div','palm-ui-progress');element.dataset.variant='bar';element.dataset.size='sm';element.dataset.tone=tone;
  element.setAttribute('role','progressbar');element.setAttribute('aria-valuemin','0');
  const track=feedbackElement(document,'div','palm-ui-progress__track');track.setAttribute('aria-hidden','true');track.append(feedbackElement(document,'span','palm-ui-progress__fill'));element.append(track);
  return {element,update(value:number,max:number,label:string){element.setAttribute('aria-label',label);element.setAttribute('aria-valuemax',String(max));element.setAttribute('aria-valuenow',String(value));element.style.setProperty('--palm-ui-progress-value',String(max>0?Math.max(0,Math.min(1,value/max)):0));}};
}
