import {test,expect} from '@playwright/test';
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
 const before=await spotlight.evaluate(el=>parseFloat(el.style.width));
 await page.evaluate(()=>window.api.tour.update({spotlightPadding:20}));
 await expect.poll(()=>spotlight.evaluate(el=>parseFloat(el.style.width))).toBeCloseTo(before+24,4);
 expect(await page.evaluate(()=>window.api.tour.getSnapshot().step)).toBe(1);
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
