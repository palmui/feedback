import {test,expect} from './coverage-fixture.mjs';
test.beforeEach(async({page})=>{await page.goto('/tests/browser/indicators.html');await expect(page.locator('body')).toHaveAttribute('data-ready','true');});
test('progress supports buffered, segmented, ring and indeterminate states without replacing its root',async({page})=>{
 const root=page.getByRole('progressbar',{name:'Progress'}),original=await root.elementHandle();
 try{
 await expect(root).toHaveAttribute('aria-valuenow','35');await expect(root).toContainText('35%');await expect(root.locator('.palm-ui-progress__buffer')).toHaveCount(1);
 expect(await root.evaluate(el=>[el.style.getPropertyValue('--palm-ui-progress-value'),el.style.getPropertyValue('--palm-ui-progress-buffer')])).toEqual(['0.35','0.7']);
 await page.evaluate(()=>window.api.progress.update({variant:'segmented',segments:10}));
 await expect(root.locator('.palm-ui-progress__segment')).toHaveCount(10);await expect(root.locator('[data-filled]')).toHaveCount(4);
 await page.evaluate(()=>window.api.progress.update({value:null}));await expect(root).not.toHaveAttribute('aria-valuenow');await expect(root).toHaveAttribute('data-indeterminate','true');
 await expect(root.locator('.palm-ui-progress__fill')).toHaveCount(1);await expect(root.locator('.palm-ui-progress__value')).toHaveCount(0);
 await page.evaluate(()=>window.api.progress.update({variant:'ring',value:0}));await expect(root.locator('.palm-ui-progress__ring-fill')).toHaveAttribute('opacity','0');
 await page.evaluate(()=>window.api.progress.update({value:75,max:150}));await expect(root.locator('.palm-ui-progress__ring-fill')).toHaveAttribute('stroke-dasharray','50 100');
 expect(await root.evaluate((el,node)=>el===node,original)).toBe(true);
 await expect(root).toContainText('50%');
 await expect(root).toHaveAttribute('aria-valuenow','75');await expect(root).toHaveAttribute('aria-valuemax','150');
 expect(await page.evaluate(()=>window.api.progress.getSnapshot())).toMatchObject({bounded:75,limit:150,ratio:.5,percent:'50%'});
 await page.evaluate(()=>{window.api.progress.destroy();window.api.progress.destroy();});
 await expect(root).toHaveCount(0);await expect(page.locator('#keep')).toHaveText('Keep');
 expect(await original.evaluate(node=>node.isConnected)).toBe(false);
 }finally{await original.dispose();}
});
test('spinner delay, cosmetic updates, restart and teardown follow a single cancellable timer',async({page})=>{
 await page.clock.install({time:new Date('2026-01-01T00:00:00Z')});await page.clock.pauseAt(new Date('2026-01-01T00:01:00Z'));
 const root=page.getByRole('status',{name:'Loading'});
 await page.evaluate(()=>window.api.spinner.update({active:true}));await page.clock.runFor(60);await expect(root).toHaveCount(0);
 await page.evaluate(()=>window.api.spinner.update({variant:'spokes',speed:2}));await page.clock.runFor(40);await expect(root).toBeVisible();await expect(root.locator('.palm-ui-spinner__part')).toHaveCount(8);
 await expect(root).toHaveAttribute('style',/--palm-ui-spinner-duration: 0.5s/);
 await page.evaluate(()=>window.api.spinner.restart());await expect(root).toHaveCount(0);await page.clock.runFor(100);await expect(root).toBeVisible();
 for(const [variant,count] of [['ring',2],['sweeping-arc',1],['dots',3],['bars',3],['pulse',1],['orbit',1]]){await page.evaluate(variant=>window.api.spinner.update({variant}),variant);await expect(root).toHaveAttribute('data-variant',variant);await expect(root.locator(variant==='ring'||variant==='sweeping-arc'?'circle':'.palm-ui-spinner__part')).toHaveCount(count);}
 await page.evaluate(()=>{window.api.spinner.restart();window.api.spinner.destroy()});await page.clock.runFor(1000);await expect(root).toHaveCount(0);await expect(page.locator('#keep')).toBeAttached();
});

test('indicator updates do not mutate unchanged DOM or replace animation nodes',async({page})=>{
 const result=await page.evaluate(()=>{
   const {progress,spinner}=window.api;
   progress.update({variant:'segmented',segments:10});
   spinner.update({active:true,delay:0,variant:'dots'});
   const observer=new MutationObserver(()=>{});
   for(const binding of [progress,spinner])observer.observe(binding.element,{attributes:true,childList:true,characterData:true,subtree:true});
   const parts=[...progress.element.querySelectorAll('.palm-ui-progress__segment')];
   const animated=spinner.element.firstElementChild;
   const label=progress.element.querySelector('.palm-ui-progress__value').firstChild;
   progress.update({value:35});
   spinner.update({active:true,delay:0,variant:'dots'});
   const unchanged=observer.takeRecords().length;
   progress.update({value:36});
   const changes=observer.takeRecords().map(record=>record.attributeName??record.type);
   const stable=parts.every((part,index)=>part===progress.element.querySelectorAll('.palm-ui-progress__segment')[index])&&spinner.element.firstElementChild===animated;
   const percent=progress.element.querySelector('.palm-ui-progress__value').textContent;
   observer.disconnect();
   return {unchanged,changes,stable,percent,hadLabel:!!label};
 });
 expect(result).toEqual({unchanged:0,changes:['aria-valuenow','style','childList'],stable:true,percent:'36%',hadLabel:true});
});
