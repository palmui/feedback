import { assertPollOptions, calculatePollResults, canVoteInPoll, DEFAULT_POLL_LABELS, type PollOption, type PollOptionSlot, type PollProps } from './poll.js';

export interface NativePollOptions extends PollProps {
  onChange?: ((id: string) => void) | undefined;
  onVote?: ((id: string, option: PollOption) => void) | undefined;
  renderOption?: ((scope: PollOptionSlot, document: Document) => Node | string) | undefined;
  renderFooter?: ((scope: {total:number;totalExact:bigint;formattedTotal:string}, document: Document) => Node | string) | undefined;
}
export interface NativePollBinding {
  readonly element: HTMLFieldSetElement;
  readonly voted: string | null;
  update(options: Partial<NativePollOptions>): void;
  destroy(): void;
}
let nextId=0;
/** The binding owns its fieldset; caller-provided content is rendered as nodes or text. */
export function mountPoll(host: HTMLElement, initial: NativePollOptions): NativePollBinding {
  assertPollOptions(initial.options);
  const document=host.ownerDocument;
  const make=<K extends keyof HTMLElementTagNameMap>(tag:K,cls:string):HTMLElementTagNameMap[K]=>{
    const node=document.createElement(tag);node.className=cls;return node;
  };
  const root=make('fieldset','palm-ui-poll'),legend=make('legend','palm-ui-poll__question');
  do{root.id='palm-poll-'+(++nextId);}while(document.getElementById(root.id));
  const results=make('div','palm-ui-poll__results'),list=make('ul','palm-ui-poll__options');
  list.setAttribute('role','list');results.append(list);
  let options={...initial},localVote=options.defaultValue??null,disposed=false;
  const buttons=new Map<string,HTMLButtonElement>(),byButton=new Map<HTMLButtonElement,PollOption>();
  const voted=()=>options.modelValue===undefined?localVote:options.modelValue;
  const revealed=()=>Boolean(options.showResults)||voted()!==null;
  const attr=(node:Element,key:string,value:boolean)=>{if(value)node.setAttribute(key,'true');else node.removeAttribute(key);};
  function checkIcon() {
    const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
    for(const [key,value] of Object.entries({viewBox:'0 0 24 24',width:'16',height:'16',fill:'none',stroke:'currentColor','stroke-width':'2','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}))svg.setAttribute(key,value);
    // Tabler Icons v3.51.0 (MIT); see THIRD_PARTY_NOTICES.md.
    path.setAttribute('d','M5 12l5 5l10 -10');svg.append(path);return svg;
  }
  function render() {
    const active=document.activeElement,inside=root.contains(active),focusedId=[...buttons].find(([,button])=>button===active)?.[0];
    const isResult=revealed(),copy={...DEFAULT_POLL_LABELS,...options.labels};
    const calculated=calculatePollResults(options.options,voted());
    const formatNumber=new Intl.NumberFormat(options.locale??'ru');
    const formatPercent=new Intl.NumberFormat(options.locale??'ru',{style:'percent',maximumFractionDigits:0});
    const formattedTotal=formatNumber.format(calculated.totalExact);
    root.dataset.size=options.size??'md';root.dataset.tone=options.tone??'accent';attr(root,'data-animate',options.animate??true);
    legend.textContent=options.question;
    root.replaceChildren(legend);buttons.clear();byButton.clear();list.replaceChildren();results.replaceChildren(list);
    if(!options.options.length){
      const empty=make('p','palm-ui-poll__message');empty.textContent=copy.empty;root.append(empty);return;
    }
    if(isResult){results.setAttribute('role','group');results.setAttribute('aria-label',copy.results);results.tabIndex=-1;}
    else{results.removeAttribute('role');results.removeAttribute('aria-label');results.removeAttribute('tabindex');}
    attr(list,'aria-busy',!isResult&&Boolean(options.pending));
    for(const [index,row] of calculated.rows.entries()){
      const li=make('li','palm-ui-poll__row');attr(li,'data-selected',row.selected);
      if(isResult){const bar=make('span','palm-ui-poll__bar');bar.style.setProperty('--palm-ui-poll-share',String(row.fraction));bar.setAttribute('aria-hidden','true');li.append(bar);}
      const label=make('span','palm-ui-poll__label');label.id=root.id+'-option-'+index;attr(label,'aria-hidden',!isResult);
      label.append(options.renderOption?.({option:row.option,result:isResult,selected:row.selected},document)??row.option.label);li.append(label);
      if(isResult){const percent=make('span','palm-ui-poll__percent');percent.textContent=formatPercent.format(row.percentage/100);li.append(percent);}
      const mark=make('span','palm-ui-poll__mark');
      if(row.selected){const sr=make('span','palm-ui-poll__sr-only');sr.textContent=copy.selected;mark.append(checkIcon(),sr);}
      else if(!isResult){const indicator=make('span','palm-ui-poll__indicator');indicator.setAttribute('aria-hidden','true');mark.append(indicator);}
      li.append(mark);
      if(!isResult){
        const button=make('button','palm-ui-poll__vote');button.type='button';button.setAttribute('aria-labelledby',label.id);
        button.disabled=Boolean(options.disabled||row.option.disabled);attr(button,'aria-disabled',Boolean(options.pending));
        buttons.set(row.option.id,button);byButton.set(button,row.option);li.append(button);
      }
      list.append(li);
    }
    if(isResult){
      const footer=make('div','palm-ui-poll__footer');
      if(options.renderFooter)footer.append(options.renderFooter({total:calculated.total,totalExact:calculated.totalExact,formattedTotal},document));
      else{const span=document.createElement('span'),strong=document.createElement('strong');strong.textContent=formattedTotal;span.append(copy.total+' ',strong);footer.append(span);}
      results.append(footer);
    }else if(options.pending){const status=make('p','palm-ui-poll__message');status.setAttribute('role','status');status.textContent=copy.pending;results.append(status);}
    root.append(results);
    if(inside&&root.isConnected&&(document.activeElement===document.body||document.activeElement===null)){
      const target=isResult?results:(focusedId?buttons.get(focusedId):undefined);
      if(target&&!target.matches(':disabled'))target.focus({preventScroll:true});
      else [...buttons.values()].find(button=>!button.matches(':disabled'))?.focus({preventScroll:true});
    }
  }
  function click(event: MouseEvent) {
    if(disposed||event.defaultPrevented)return;
    const target=event.target;
    if(!target||typeof (target as Element).closest!=='function')return;
    const button=(target as Element).closest<HTMLButtonElement>('button.palm-ui-poll__vote');
    const option=button?byButton.get(button):undefined;
    if(!button||!option||button.matches(':disabled')||!canVoteInPoll(options,voted(),option))return;
    if(options.modelValue===undefined){localVote=option.id;render();}
    options.onChange?.(option.id);if(!disposed)options.onVote?.(option.id,option);
  }
  render();root.addEventListener('click',click);host.append(root);
  return {element:root,get voted(){return voted();},
    update(next){if(disposed)return;const candidate={...options,...next};assertPollOptions(candidate.options);options=candidate;render();},
    destroy(){if(disposed)return;disposed=true;root.removeEventListener('click',click);buttons.clear();byButton.clear();root.remove();},
  };
}
