import {test,expect} from './coverage-fixture.mjs';
test.beforeEach(async({page})=>{await page.goto('/tests/browser/tour.html');await expect(page.locator('body')).toHaveAttribute('data-ready','true');});
test('tour navigates, highlights a live target, falls back on removal and restores focus',async({page})=>{
 const start=page.getByRole('button',{name:'Start'});await start.click();
 const dialog=page.getByRole('dialog',{name:'Intro'});await expect(dialog).toBeVisible();await expect(dialog.getByRole('button',{name:'Next'})).toBeFocused();
 await expect(dialog.locator('.palm-ui-tour__shade')).toBeVisible();
 await page.keyboard.press('ArrowRight');const anchored=page.getByRole('dialog',{name:'Anchored'});
 await expect(anchored.locator('.palm-ui-tour__spotlight')).toBeVisible();await expect(anchored.locator('.palm-ui-tour__card')).toHaveAttribute('data-anchored','true');
 await page.evaluate(()=>document.getElementById('target').remove());
 await expect(anchored.locator('.palm-ui-tour__spotlight')).toBeHidden();await expect(anchored.locator('.palm-ui-tour__shade')).toBeVisible();
 await anchored.getByRole('button',{name:'Next'}).click();const missing=page.getByRole('dialog',{name:'Missing'});
 await expect(missing.locator('.palm-ui-tour__shade')).toBeVisible();
 await page.evaluate(()=>{const target=document.createElement('button');target.id='late';target.textContent='Late';target.style.cssText='position:absolute;left:80px;top:120px';document.body.append(target)});
 await expect(missing.locator('.palm-ui-tour__spotlight')).toBeVisible();
 await missing.getByRole('button',{name:'Finish'}).click();await expect(page.locator('.palm-ui-tour')).toBeHidden();await expect(start).toBeFocused();
 expect(await page.evaluate(()=>window.api.events)).toEqual([['step',1],['step',2],['open',false],'finish']);
});
test('controlled navigation and dismissal can be rejected without losing the current step',async({page})=>{
 await page.evaluate(()=>window.api.tour.update({controlledOpen:true,controlledStep:true,progress:'bar'}));
 await page.getByRole('button',{name:'Start'}).click();const intro=page.getByRole('dialog',{name:'Intro'});
 await intro.getByRole('button',{name:'Next'}).click();await expect(intro).toBeVisible();
 await expect(intro.getByRole('progressbar')).toHaveAttribute('aria-valuenow','1');
 await page.keyboard.press('Escape');await expect(intro).toBeVisible();
 expect(await page.evaluate(()=>window.api.events)).toEqual([['step',1],['open',false]]);
 await page.evaluate(()=>window.api.tour.update({onStepChange:value=>window.api.tour.setStep(value),onOpenChange:value=>window.api.tour.setOpen(value)}));
 await intro.getByRole('button',{name:'Next'}).click();await expect(page.getByRole('dialog',{name:'Anchored'})).toBeVisible();
 await page.keyboard.press('Escape');await expect(page.locator('.palm-ui-tour')).toBeHidden();
});
test('empty steps, replaced content and destroy clean up a live tour',async({page})=>{
 await page.getByRole('button',{name:'Start'}).click();await page.evaluate(()=>window.api.tour.update({progress:'dots',renderContent:()=>'<img src=x onerror=alert(1)>'}));
 const root=page.locator('.palm-ui-tour');await expect(root.locator('.palm-ui-tour__custom')).toHaveText('<img src=x onerror=alert(1)>');await expect(root.locator('img')).toHaveCount(0);
 await expect(root.locator('.palm-ui-tour__dots span')).toHaveCount(3);
 await page.evaluate(()=>window.api.tour.update({steps:[]}));await expect(root).toBeHidden();
 expect(await page.evaluate(()=>window.api.tour.getSnapshot())).toEqual({open:false,step:-1,count:0});
 await page.evaluate(()=>{window.api.tour.update({steps:window.api.steps});window.api.tour.start(1);});
 await expect(root.locator('.palm-ui-tour__spotlight')).toBeVisible();
 await page.evaluate(()=>{window.api.tour.destroy();window.api.tour.destroy();});
 await expect(root).toHaveCount(0);await expect(page.locator('#keep')).toHaveText('Keep');
});

test('tour restores the next-button focus when back disappears and observes anchor visibility',async({page})=>{
 await page.getByRole('button',{name:'Start'}).click();
 await page.getByRole('dialog',{name:'Intro'}).getByRole('button',{name:'Next'}).click();
 const dialog=page.getByRole('dialog',{name:'Anchored'}),spotlight=dialog.locator('.palm-ui-tour__spotlight');
 await expect(spotlight).toBeVisible();
 await page.evaluate(()=>document.getElementById('target').style.visibility='hidden');
 await expect(spotlight).toBeHidden();
 await page.evaluate(()=>document.getElementById('target').style.visibility='visible');
 await expect(spotlight).toBeVisible();
 await dialog.getByRole('button',{name:'Back'}).click();
 await expect(page.getByRole('dialog',{name:'Intro'}).getByRole('button',{name:'Next'})).toBeFocused();
});

test('changing tour padding updates the shared spotlight without changing steps',async({page})=>{
 await page.getByRole('button',{name:'Start'}).click();await page.getByRole('button',{name:'Next',exact:true}).click();
 const spotlight=page.locator('.palm-ui-tour__spotlight');await expect(spotlight).toBeVisible();
 const read=()=>spotlight.evaluate(el=>{
  const target=document.getElementById('target').getBoundingClientRect();
  return {left:parseFloat(el.style.left)-target.left,top:parseFloat(el.style.top)-target.top,width:parseFloat(el.style.width)-target.width,height:parseFloat(el.style.height)-target.height};
 });
 const error=async padding=>{
  const actual=await read(),expected={left:-padding,top:-padding,width:padding*2,height:padding*2};
  return Math.max(...Object.keys(expected).map(key=>Math.abs(actual[key]-expected[key])));
 };
 // CSSOM serializes fractional pixel values with limited decimal precision.
 // The sub-millipixel allowance does not tolerate a layout-pixel regression.
 await expect.poll(()=>error(8)).toBeLessThan(.001);
 await page.evaluate(()=>window.api.tour.update({spotlightPadding:20}));
 await expect.poll(()=>error(20)).toBeLessThan(.001);
 expect(await page.evaluate(()=>window.api.tour.getSnapshot())).toEqual({open:true,step:1,count:3});
 expect(await page.evaluate(()=>window.api.events)).toEqual([['step',1]]);
});

test('tour subscriber may supersede step navigation and reopen after dismissal',async({page})=>{
 await page.getByRole('button',{name:'Start'}).click();
 await page.evaluate(()=>{
   const {tour}=window.api;let replaced=false,reopened=false;
   tour.subscribe(()=>{const state=tour.getSnapshot();if(state.open&&state.step===1&&!replaced){replaced=true;tour.setStep(2);}
     if(!state.open&&!reopened){reopened=true;tour.setOpen(true);}
   });
 });
 await page.getByRole('button',{name:'Next',exact:true}).click();
 await expect(page.getByRole('dialog',{name:'Missing'})).toBeVisible();
 expect(await page.evaluate(()=>window.api.events)).toEqual([]);
 await page.getByRole('button',{name:'Finish'}).click();
 await expect(page.getByRole('dialog',{name:'Missing'})).toBeVisible();
 expect(await page.evaluate(()=>window.api.events)).toEqual([]);
});
test('reentrant content renderer and target resolver cannot replace a newer tour step',async({page})=>{
 await page.getByRole('button',{name:'Start'}).click();
 await page.evaluate(()=>{
   const {tour}=window.api;
   tour.update({renderContent:(item,index)=>{if(index===1){tour.setStep(2);return 'Obsolete content';}return item.title+' content';}});
 });
 await page.getByRole('button',{name:'Next',exact:true}).click();
 await expect(page.getByRole('dialog',{name:'Missing'})).toBeVisible();
 await expect(page.locator('.palm-ui-tour__custom')).toHaveText('Missing content');
 expect(await page.evaluate(()=>window.api.events)).toEqual([]);
 await page.evaluate(()=>{
   const {tour,steps}=window.api;
   tour.update({renderContent:undefined,steps:[steps[0],{...steps[1],target:()=>{tour.setStep(2);return document.getElementById('target');}},steps[2]]});
   tour.setStep(1);
 });
 await expect(page.getByRole('dialog',{name:'Missing'})).toBeVisible();
 await expect(page.locator('.palm-ui-tour__spotlight')).toBeHidden();
 await expect(page.locator('.palm-ui-tour__card')).not.toHaveAttribute('data-anchored');
 await page.evaluate(()=>window.api.tour.destroy());
 await expect(page.locator('.palm-ui-tour')).toHaveCount(0);
});

for (const mode of ['open','closed']) {
 test('tour placement tracks local selectors, scrolling and replacement in '+mode+' nested shadow roots',async({page})=>{
  const result=await page.evaluate(async mode=>{
   const {observeTourPlacement}=await import('/dist/index.js');
   const outer=document.createElement('div');outer.style.cssText='position:fixed;top:24px;left:24px;width:300px';document.body.append(outer);
   const inner=document.createElement('div');outer.attachShadow({mode:'closed'}).append(inner);
   const root=inner.attachShadow({mode}),scroll=document.createElement('div'),space=document.createElement('div'),card=document.createElement('div'),target=document.createElement('button');
   scroll.style.cssText='height:240px;overflow:auto';space.style.cssText='height:500px;padding-top:100px';card.style.cssText='position:fixed;width:180px;height:80px';target.id='shadow-target';target.textContent='Target';
   space.append(target);scroll.append(space);root.append(scroll,card);
   const duplicate=document.createElement('button');duplicate.id='shadow-target';duplicate.style.cssText='position:fixed;top:500px';document.body.append(duplicate);
   const frames=()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
   let placement,calls=0;
   const binding=observeTourPlacement({card,target:'#shadow-target',scrollIntoView:false,onPlacement:next=>{placement=next;calls++}});
   try{
    await frames();
    const matches=element=>{
     const r=element.getBoundingClientRect(),p=placement;
     return !!p&&p.target.left===r.left&&p.target.top===r.top&&p.target.width===r.width&&p.target.height===r.height&&
      p.spotlight.left===r.left-8&&p.spotlight.top===r.top-8&&p.spotlight.width===r.width+16&&p.spotlight.height===r.height+16;
    };
    const local=matches(target)&&placement.target.top!==duplicate.getBoundingClientRect().top;
    const before=placement?.target.top;scroll.scrollTop=25;await frames();
    const moved=scroll.scrollTop===25&&placement?.target.top===before-25&&matches(target);
    duplicate.remove();target.remove();await frames();const missing=placement===undefined;
    const replacement=document.createElement('button');replacement.id='shadow-target';replacement.textContent='Replacement';space.append(replacement);await frames();
    const replaced=matches(replacement);
    replacement.style.visibility='hidden';await frames();const hidden=placement===undefined;
    replacement.style.visibility='visible';await frames();const visible=matches(replacement);
    const settled=calls;
    binding.refresh();binding.schedule();binding.schedule();await frames();
    const deduplicated=calls===settled;
    binding.destroy();binding.destroy();const afterDestroy=calls;scroll.scrollTop=50;replacement.remove();binding.refresh();binding.schedule();await frames();
    return {local,moved,missing,replaced,hidden,visible,deduplicated,stopped:calls===afterDestroy};
   } finally {binding.destroy();outer.remove();duplicate.remove();}
  },mode);
  expect(result).toEqual({local:true,moved:true,missing:true,replaced:true,hidden:true,visible:true,deduplicated:true,stopped:true});
 });
}

test('controlled finish and skip emit completion only after an acknowledged close',async({page})=>{
 await page.evaluate(()=>{window.api.tour.update({controlledOpen:true});window.api.tour.start(2);});
 const dialog=page.getByRole('dialog',{name:'Missing'});
 await expect(dialog).toBeVisible();
 const snapshot=()=>page.evaluate(()=>window.api.tour.getSnapshot());
 await dialog.getByRole('button',{name:'Finish'}).click();await expect(dialog).toBeVisible();
 expect(await snapshot()).toEqual({open:true,step:2,count:3});
 expect(await page.evaluate(()=>window.api.events)).toEqual([['open',false]]);
 await dialog.getByRole('button',{name:'Skip'}).click();await expect(dialog).toBeVisible();
 expect(await page.evaluate(()=>window.api.events)).toEqual([['open',false],['open',false]]);
 await page.evaluate(()=>window.api.tour.update({onOpenChange:open=>{window.api.events.push(['open',open]);window.api.tour.setOpen(open);}}));
 await dialog.getByRole('button',{name:'Finish'}).click();await expect(dialog).toBeHidden();
 expect(await snapshot()).toEqual({open:false,step:2,count:3});
 expect(await page.evaluate(()=>window.api.events)).toEqual([['open',false],['open',false],['open',false],'finish']);
 await page.evaluate(()=>window.api.tour.start(0));
 const intro=page.getByRole('dialog',{name:'Intro'});
 await expect(intro).toBeVisible();await intro.getByRole('button',{name:'Skip'}).click();
 await expect(intro).toBeHidden();
 expect(await snapshot()).toEqual({open:false,step:0,count:3});
 expect(await page.evaluate(()=>window.api.events)).toEqual([['open',false],['open',false],['open',false],'finish',['open',false],'skip']);
});

test('placement releases actual observers and unanchored steps create none',async({page})=>{
 const result=await page.evaluate(async()=>{
  const {observeTourPlacement}=await import('/dist/index.js');
  const OriginalResize=window.ResizeObserver,OriginalMutation=window.MutationObserver;
  const allocations=[];
  function tracked(Original,kind){
   return class extends Original{
    constructor(callback){super(callback);this.record={kind,targets:new Set(),disconnects:0};allocations.push(this.record);}
    observe(target,options){super.observe(target,options);this.record.targets.add(target);}
    disconnect(){super.disconnect();this.record.disconnects++;this.record.targets.clear();}
   };
  }
  window.ResizeObserver=tracked(OriginalResize,'resize');
  window.MutationObserver=tracked(OriginalMutation,'mutation');
  const card=document.createElement('div'),target=document.createElement('button');
  card.style.cssText='position:fixed;left:200px;top:200px;width:160px;height:80px';
  target.style.cssText='position:fixed;left:50px;top:50px;width:80px;height:30px';
  document.body.append(card,target);
  let unanchored,anchored;
  const calls=[];
  try{
   unanchored=observeTourPlacement({card,target:undefined,onPlacement:value=>calls.push(value)});
   const noAnchor=allocations.length===0&&calls.length===1&&calls[0]===undefined;
   unanchored.destroy();
   anchored=observeTourPlacement({card,target,scrollIntoView:false,onPlacement:value=>calls.push(value)});
   const live=allocations.some(record=>record.kind==='resize'&&record.targets.has(card)&&record.targets.has(target))&&allocations.some(record=>record.kind==='mutation'&&record.targets.has(document.documentElement));
   const positioned=!!calls.at(-1)&&calls.at(-1).target.top===50;
   anchored.destroy();anchored.destroy();
   const released=allocations.every(record=>record.targets.size===0&&record.disconnects>0);
   const count=calls.length;
   target.style.top='80px';anchored.refresh();anchored.schedule();
   await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
   return {noAnchor,live,positioned,released,stopped:calls.length===count};
  }finally{unanchored?.destroy();anchored?.destroy();window.ResizeObserver=OriginalResize;window.MutationObserver=OriginalMutation;card.remove();target.remove();}
 });
 expect(result).toEqual({noAnchor:true,live:true,positioned:true,released:true,stopped:true});
});
