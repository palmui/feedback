import {test,expect} from '@playwright/test';
test.beforeEach(async({page})=>{await page.goto('/tests/browser/indicators.html');await expect(page.locator('body')).toHaveAttribute('data-ready','true');});
test('progress supports buffered, segmented, ring and indeterminate states without replacing its root',async({page})=>{
 const root=page.getByRole('progressbar',{name:'Progress'});await root.evaluate(el=>el.dataset.identity='stable');
 await expect(root).toHaveAttribute('aria-valuenow','35');await expect(root).toContainText('35%');await expect(root.locator('.palm-ui-progress__buffer')).toHaveCount(1);
 await page.evaluate(()=>window.api.progress.update({variant:'segmented',segments:10}));
 await expect(root.locator('.palm-ui-progress__segment')).toHaveCount(10);await expect(root.locator('[data-filled]')).toHaveCount(4);
 await page.evaluate(()=>window.api.progress.update({value:null}));await expect(root).not.toHaveAttribute('aria-valuenow');await expect(root).toHaveAttribute('data-indeterminate','true');
 await expect(root.locator('.palm-ui-progress__fill')).toHaveCount(1);await expect(root.locator('.palm-ui-progress__value')).toHaveCount(0);
 await page.evaluate(()=>window.api.progress.update({variant:'ring',value:0}));await expect(root.locator('.palm-ui-progress__ring-fill')).toHaveAttribute('opacity','0');
 await page.evaluate(()=>window.api.progress.update({value:75,max:150}));await expect(root.locator('.palm-ui-progress__ring-fill')).toHaveAttribute('stroke-dasharray','50 100');
 await expect(root).toHaveAttribute('data-identity','stable');await expect(root).toContainText('50%');
 await page.evaluate(()=>window.api.progress.destroy());await expect(root).toHaveCount(0);await expect(page.locator('#keep')).toHaveText('Keep');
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
