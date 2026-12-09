import {test,expect} from './coverage-fixture.mjs';
test.beforeEach(async({page})=>{await page.goto('/tests/browser/timeline.html');await expect(page.locator('body')).toHaveAttribute('data-ready','true');});
test('timeline uses civil day grouping, text-safe content and semantic current status',async({page})=>{
 const root=page.locator('.palm-ui-timeline');await expect(root.locator('.palm-ui-timeline__day:visible')).toHaveText(['yesterday','today']);
 await expect(root.locator('li[aria-current="step"]')).toContainText('Second');
 await expect(root.locator('time:visible')).toHaveCount(2);await expect(root.locator('img')).toHaveCount(0);await expect(root).toContainText('<img src=x onerror=alert(1)>');
 const read=()=>root.locator('li[data-event-id]').evaluateAll(rows=>rows.map(row=>{
  const time=row.querySelector('time');return {id:row.dataset.eventId,time:time.hidden?null:time.textContent.replace(/\s+/gu,' ').trim(),date:time.hidden?null:time.dateTime,current:row.getAttribute('aria-current')};
 }));
 expect(await read()).toEqual([{id:'one',time:'11:30 PM',date:'2026-07-12T23:30:00.000Z',current:null},{id:'two',time:'1:00 AM',date:'2026-07-13T01:00:00.000Z',current:'step'},{id:'bad',time:null,date:null,current:null}]);
 const original=await root.evaluateHandle(node=>new Map([...node.querySelectorAll('li[data-event-id]')].map(row=>[row.dataset.eventId,row])));
 try{
  await page.evaluate(()=>window.api.timeline.update({timeZone:'America/New_York'}));
  await expect(root.locator('.palm-ui-timeline__day:visible')).toHaveText(['yesterday']);
  expect(await read()).toEqual([{id:'one',time:'7:30 PM',date:'2026-07-12T23:30:00.000Z',current:null},{id:'two',time:'9:00 PM',date:'2026-07-13T01:00:00.000Z',current:'step'},{id:'bad',time:null,date:null,current:null}]);
  expect(await root.evaluate((node,initial)=>[...node.querySelectorAll('li[data-event-id]')].every(row=>row===initial.get(row.dataset.eventId)),original)).toBe(true);
  await expect(root.locator('li')).toHaveCount(3);
 }finally{await original.dispose();}
});
test('expansion keeps row identity, handles controlled rejection and ignores programmatic changes',async({page})=>{
 const row=page.locator('[data-event-id="one"]'),button=row.getByRole('button',{name:'First'});
 const original=await row.evaluateHandle(node=>({row:node,button:node.querySelector('button'),details:node.querySelector('.palm-ui-timeline__details')}));
 try{
 await button.focus();await page.keyboard.press('Enter');
 await expect(button).toHaveAttribute('aria-expanded','true');await expect(row.locator('.palm-ui-timeline__details')).toBeVisible();
 expect(await row.evaluate((node,initial)=>node===initial.row&&node.querySelector('button')===initial.button&&node.querySelector('.palm-ui-timeline__details')===initial.details,original)).toBe(true);
 await expect(button).toBeFocused();
 const details=row.locator('.palm-ui-timeline__details');
 await expect(button).toHaveAttribute('aria-controls',await details.getAttribute('id'));
 expect(await details.evaluate(el=>el.inert)).toBe(false);
 await page.evaluate(()=>window.api.timeline.update({controlledExpanded:true}));
 await button.click();await expect(button).toHaveAttribute('aria-expanded','true');
 expect(await page.evaluate(()=>window.api.events)).toEqual([['one'],[]]);
 await page.evaluate(()=>window.api.timeline.setExpandedKeys([]));await expect(button).toHaveAttribute('aria-expanded','false');
 expect(await page.evaluate(()=>window.api.events)).toEqual([['one'],[]]);
 await expect(details).toBeHidden();expect(await details.evaluate(el=>el.inert)).toBe(true);
 await page.evaluate(()=>window.api.timeline.update({onExpandedChange:keys=>{window.api.events.push([...keys]);window.api.timeline.setExpandedKeys(keys);}}));
 await button.click();await expect(button).toHaveAttribute('aria-expanded','true');await expect(details).toBeVisible();
 expect(await page.evaluate(()=>window.api.timeline.getSnapshot())).toEqual({expandedKeys:['one']});
 expect(await page.evaluate(()=>window.api.events)).toEqual([['one'],[],['one']]);
 }finally{await original.dispose();}
});
test('keyed update, loading and teardown preserve caller children',async({page})=>{
 const root=page.locator('.palm-ui-timeline'),original=await root.evaluateHandle(node=>new Map([...node.querySelectorAll('li[data-event-id]')].map(row=>[row.dataset.eventId,row])));
 try{
 await page.evaluate(()=>window.api.timeline.update({items:[...window.api.items].reverse(),groupByDay:false,loading:true}));
 const order=()=>root.locator('li[data-event-id]').evaluateAll(rows=>rows.map(row=>row.dataset.eventId));
 expect(await order()).toEqual(['bad','two','one']);
 expect(await root.evaluate((node,initial)=>[...node.querySelectorAll('li[data-event-id]')].every(row=>row===initial.get(row.dataset.eventId)),original)).toBe(true);
 await expect(page.getByRole('status')).toContainText('Загрузка');
 const more=page.getByRole('button',{name:'Показать ещё'});await expect(more).toBeDisabled();
 await more.evaluate(button=>button.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true})));
 expect(await page.evaluate(()=>window.api.events)).toEqual([]);
 await page.evaluate(()=>window.api.timeline.update({loading:false}));await page.getByRole('button',{name:'Показать ещё'}).click();
 expect(await page.evaluate(()=>window.api.events)).toEqual(['more']);
 const rejected=await page.evaluate(()=>{
  const {timeline,items}=window.api,prior=timeline.getSnapshot(),markup=timeline.element.outerHTML;
  let error;try{timeline.update({items:[items[0],items[0]],loading:true});}catch(cause){error=cause.name;}
  return {error,sameSnapshot:timeline.getSnapshot()===prior,sameMarkup:timeline.element.outerHTML===markup};
 });
 expect(rejected).toEqual({error:'TypeError',sameSnapshot:true,sameMarkup:true});
 expect(await order()).toEqual(['bad','two','one']);
 await expect(root.locator('li')).toHaveCount(3);
 await page.evaluate(()=>{window.api.timeline.destroy();window.api.timeline.destroy();});
 await expect(root).toHaveCount(0);await expect(page.locator('#keep')).toHaveText('Keep');
 expect(await original.evaluate(nodes=>[...nodes.values()].every(row=>!row.isConnected))).toBe(true);
 }finally{await original.dispose();}
});

test('timeline subscriber can replace expansion without notifying an obsolete key set',async({page})=>{
 await page.evaluate(()=>{
   const {timeline}=window.api;let replaced=false;
   timeline.subscribe(()=>{if(!replaced&&timeline.getSnapshot().expandedKeys.includes('one')){replaced=true;timeline.setExpandedKeys(['two']);}});
 });
 await page.getByRole('button',{name:'First',exact:true}).click();
 await expect(page.getByRole('button',{name:'First',exact:true})).toHaveAttribute('aria-expanded','false');
 await expect(page.getByRole('button',{name:'Second',exact:true})).toHaveAttribute('aria-expanded','true');
 expect(await page.evaluate(()=>window.api.events)).toEqual([]);
});
