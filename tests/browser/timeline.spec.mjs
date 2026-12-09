import {test,expect} from './coverage-fixture.mjs';
test.beforeEach(async({page})=>{await page.goto('/tests/browser/timeline.html');await expect(page.locator('body')).toHaveAttribute('data-ready','true');});
test('timeline uses civil day grouping, text-safe content and semantic current status',async({page})=>{
 const root=page.locator('.palm-ui-timeline');await expect(root.locator('.palm-ui-timeline__day:visible')).toHaveText(['yesterday','today']);
 await expect(root.locator('li[aria-current="step"]')).toContainText('Second');
 await expect(root.locator('time:visible')).toHaveCount(2);await expect(root.locator('img')).toHaveCount(0);await expect(root).toContainText('<img src=x onerror=alert(1)>');
 await page.evaluate(()=>window.api.timeline.update({timeZone:'America/New_York'}));
 await expect(root.locator('.palm-ui-timeline__day:visible')).toHaveCount(1);
 await expect(root.locator('li')).toHaveCount(3);
});
test('expansion keeps row identity, handles controlled rejection and ignores programmatic changes',async({page})=>{
 const row=page.locator('[data-event-id="one"]'),button=row.getByRole('button',{name:'First'});
 await row.evaluate(el=>el.dataset.identity='stable');await button.focus();await page.keyboard.press('Enter');
 await expect(button).toHaveAttribute('aria-expanded','true');await expect(row.locator('.palm-ui-timeline__details')).toBeVisible();
 await expect(row).toHaveAttribute('data-identity','stable');await expect(button).toBeFocused();
 await page.evaluate(()=>window.api.timeline.update({controlledExpanded:true}));
 await button.click();await expect(button).toHaveAttribute('aria-expanded','true');
 expect(await page.evaluate(()=>window.api.events)).toEqual([['one'],[]]);
 await page.evaluate(()=>window.api.timeline.setExpandedKeys([]));await expect(button).toHaveAttribute('aria-expanded','false');
 expect(await page.evaluate(()=>window.api.events.length)).toBe(2);
});
test('keyed update, loading and teardown preserve caller children',async({page})=>{
 const row=page.locator('[data-event-id="two"]');await row.evaluate(el=>el.dataset.identity='stable');
 await page.evaluate(()=>window.api.timeline.update({items:[...window.api.items].reverse(),groupByDay:false,loading:true}));
 await expect(row).toHaveAttribute('data-identity','stable');await expect(page.getByRole('status')).toContainText('Загрузка');
 await expect(page.getByRole('button',{name:'Показать ещё'})).toBeDisabled();
 await page.evaluate(()=>window.api.timeline.update({loading:false}));await page.getByRole('button',{name:'Показать ещё'}).click();
 expect(await page.evaluate(()=>window.api.events)).toEqual(['more']);
 expect(await page.evaluate(()=>{try{window.api.timeline.update({items:[window.api.items[0],window.api.items[0]]});return false;}catch{return true;}})).toBe(true);
 await expect(page.locator('.palm-ui-timeline li')).toHaveCount(3);
 await page.evaluate(()=>{window.api.timeline.destroy();window.api.timeline.destroy();});
 await expect(page.locator('.palm-ui-timeline')).toHaveCount(0);await expect(page.locator('#keep')).toHaveText('Keep');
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
