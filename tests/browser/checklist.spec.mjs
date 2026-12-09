import {test,expect} from './coverage-fixture.mjs';
test.beforeEach(async({page})=>{await page.goto('/tests/browser/checklist.html');await expect(page.locator('body')).toHaveAttribute('data-ready','true');});
test('checklist tracks required items, preserves row identity and advances incomplete details',async({page})=>{
 const root=page.locator('.palm-ui-setup-checklist'),team=root.locator('[data-task-id="team"]');
 await expect(root.getByRole('checkbox',{name:'Profile'})).toBeDisabled();await expect(root.getByRole('progressbar')).toHaveAttribute('aria-valuenow','1');
 await expect(team.getByRole('button',{name:'Team'})).toHaveAttribute('aria-expanded','true');
 const original=await team.evaluateHandle(row=>({row,check:row.querySelector('input'),trigger:row.querySelector('.palm-ui-setup-checklist__trigger')}));
 try{
 await team.getByRole('button',{name:'Invite'}).click();
 expect(await page.evaluate(()=>window.api.events)).toEqual(['team']);
 await team.getByRole('checkbox').check();
 expect(await team.evaluate((row,initial)=>row===initial.row&&row.querySelector('input')===initial.check&&row.querySelector('.palm-ui-setup-checklist__trigger')===initial.trigger,original)).toBe(true);
 await expect(team.getByRole('button',{name:'Team'})).toHaveAttribute('aria-expanded','false');
 expect(await page.evaluate(()=>window.api.checklist.getSnapshot())).toMatchObject({completed:['team'],completeIds:['team','profile'],count:2,total:3,complete:false,activeTask:'project'});
 await expect(root.getByRole('button',{name:'Project',exact:true})).toHaveAttribute('aria-expanded','true');
 await expect(root.getByRole('button',{name:'Create'})).toBeVisible();await expect(root.locator('a[href^="javascript:"]')).toHaveCount(0);
 await root.getByRole('checkbox',{name:'Project'}).check();
 await expect(root.getByRole('progressbar')).toHaveAttribute('aria-valuenow','3');await expect(root.getByRole('progressbar')).toHaveAttribute('aria-valuemax','3');
 expect(await page.evaluate(()=>window.api.events)).toEqual(['team',['team'],['team','project'],'complete']);
 await root.getByRole('checkbox',{name:'Optional'}).check();
 expect(await page.evaluate(()=>window.api.events)).toEqual(['team',['team'],['team','project'],'complete',['team','project','optional']]);
 await expect(root.getByRole('progressbar')).toHaveAttribute('aria-valuenow','3');
 expect(await page.evaluate(()=>window.api.checklist.getSnapshot())).toMatchObject({completed:['team','project','optional'],count:3,total:3,complete:true,activeTask:null});
 }finally{await original.dispose();}
});
test('controlled rejection reconciles checkboxes and dismissal; keyboard navigation uses native triggers',async({page})=>{
 const root=page.locator('.palm-ui-setup-checklist');await page.evaluate(()=>window.api.checklist.update({controlledCompleted:true,controlledDismissed:true}));
 const input=root.getByRole('checkbox',{name:'Team'});await input.click();await expect(input).not.toBeChecked();
 expect(await page.evaluate(()=>window.api.events)).toEqual([['team']]);
 await root.getByRole('button',{name:'Team',exact:true}).focus();await page.keyboard.press('ArrowDown');await expect(root.getByRole('button',{name:'Project',exact:true})).toBeFocused();
 await page.keyboard.press('End');await expect(root.getByRole('button',{name:/Optional/})).toBeFocused();
 await root.getByRole('button',{name:'Закрыть'}).click();await expect(root).toBeVisible();expect(await page.evaluate(()=>window.api.events.at(-1))).toEqual(['dismissed',true]);
 await page.evaluate(()=>window.api.checklist.setDismissed(true));await expect(root).toBeHidden();await page.evaluate(()=>window.api.checklist.setDismissed(false));await expect(root).toBeVisible();
 expect(await page.evaluate(()=>window.api.events)).toEqual([['team'],['dismissed',true]]);
 await page.evaluate(()=>window.api.checklist.update({onCompletedChange:keys=>{window.api.events.push([...keys]);window.api.checklist.setCompleted(keys);}}));
 await input.check();await expect(input).toBeChecked();
 await root.getByRole('checkbox',{name:'Project'}).check();
 expect(await page.evaluate(()=>window.api.checklist.getSnapshot())).toMatchObject({completed:['team','project'],count:3,total:3,complete:true});
 expect(await page.evaluate(()=>window.api.events)).toEqual([['team'],['dismissed',true],['team'],['team','project'],'complete']);
});
test('floating checklist restores launcher focus and cleanup preserves host',async({page})=>{
 await page.evaluate(()=>window.api.checklist.update({variant:'floating'}));const root=page.locator('.palm-ui-setup-checklist'),launcher=root.getByRole('button',{name:'Setup'});
 await launcher.click();await expect(root.getByRole('region',{name:'Setup'})).toBeFocused();
 await page.keyboard.press('Escape');await expect(launcher).toBeFocused();
 await launcher.click();await root.getByRole('button',{name:'Свернуть'}).click();await expect(root.locator('.palm-ui-setup-checklist__list')).toBeHidden();
 await root.getByRole('button',{name:'Развернуть'}).click();await expect(root.locator('.palm-ui-setup-checklist__list')).toBeVisible();
 await page.evaluate(()=>{window.api.checklist.destroy();window.api.checklist.destroy();});await expect(root).toHaveCount(0);await expect(page.locator('#keep')).toHaveText('Keep');
});

test('a checklist subscriber can supersede an uncontrolled completion without a stale change event',async({page})=>{
 const root=page.locator('.palm-ui-setup-checklist');
 await page.evaluate(()=>{
   const {checklist}=window.api;let replaced=false;
   checklist.subscribe(()=>{if(!replaced&&checklist.getSnapshot().completed.includes('team')){replaced=true;checklist.setCompleted([]);}});
 });
 await root.getByRole('checkbox',{name:'Team'}).click();
 await expect(root.getByRole('checkbox',{name:'Team'})).not.toBeChecked();
 expect(await page.evaluate(()=>window.api.events)).toEqual([]);
 await root.getByRole('checkbox',{name:'Team'}).click();
 await expect(root.getByRole('checkbox',{name:'Team'})).toBeChecked();
 expect(await page.evaluate(()=>window.api.events)).toEqual([['team']]);
});

test('required completion cannot be changed by synthetic checkbox events and rejected completion never emits complete',async({page})=>{
 const root=page.locator('.palm-ui-setup-checklist'),profile=root.getByRole('checkbox',{name:'Profile'});
 await profile.evaluate(input=>{input.checked=false;input.dispatchEvent(new Event('change',{bubbles:true}));});
 const state=()=>page.evaluate(()=>window.api.checklist.getSnapshot());
 expect(await state()).toMatchObject({completed:[],completeIds:['profile'],count:1,total:3,complete:false});
 expect(await page.evaluate(()=>window.api.events)).toEqual([]);
 await page.evaluate(()=>window.api.checklist.update({completed:['team'],controlledCompleted:true}));
 await expect(profile).toBeChecked();
 const project=root.getByRole('checkbox',{name:'Project'});
 await project.click();await expect(project).not.toBeChecked();
 expect(await state()).toMatchObject({completed:['team'],count:2,total:3,complete:false});
 expect(await page.evaluate(()=>window.api.events)).toEqual([['team','project']]);
 await page.evaluate(()=>window.api.checklist.update({onCompletedChange:keys=>{window.api.events.push([...keys]);window.api.checklist.setCompleted(keys);}}));
 await project.check();
 expect(await state()).toMatchObject({completed:['team','project'],count:3,total:3,complete:true});
 expect(await page.evaluate(()=>window.api.events)).toEqual([['team','project'],['team','project'],'complete']);
 await page.evaluate(()=>window.api.checklist.setCompleted(['team']));
 expect(await state()).toMatchObject({count:2,complete:false});
 expect(await page.evaluate(()=>window.api.events)).toEqual([['team','project'],['team','project'],'complete']);
});
