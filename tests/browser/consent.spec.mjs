import {test,expect} from './coverage-fixture.mjs';
test.beforeEach(async({page})=>{await page.goto('/tests/browser/consent.html');await expect(page.locator('body')).toHaveAttribute('data-ready','true');});
test('draft choices are cancellable; required-only consent persists and version changes reset it',async({page})=>{
 const banner=page.locator('.palm-ui-cookie-consent'),settings=page.getByRole('dialog',{name:'Cookies'});
 await expect(banner).toBeVisible();await expect(banner.locator('a[href]')).toHaveCount(0);
 await banner.getByRole('button',{name:'Settings'}).click();await expect(settings).toBeVisible();
 await expect(settings.getByRole('switch',{name:'Required'})).toBeChecked();await expect(settings.getByRole('switch',{name:'Required'})).toBeDisabled();
 await settings.getByRole('switch',{name:'Analytics'}).check();
 expect(await page.evaluate(()=>window.api.consent.getSnapshot())).toEqual({selection:null,draft:['required','analytics'],settings:true});
 expect(await page.evaluate(()=>window.api.events)).toEqual([['settings',true]]);
 expect(await page.evaluate(()=>localStorage.getItem(window.api.key))).toBeNull();
 await page.keyboard.press('Escape');
 await expect(settings).toBeHidden();await expect(banner.getByRole('button',{name:'Settings'})).toBeFocused();
 expect(await page.evaluate(()=>window.api.consent.getSnapshot())).toEqual({selection:null,draft:['required'],settings:false});
 expect(await page.evaluate(()=>localStorage.getItem(window.api.key))).toBeNull();
 await banner.getByRole('button',{name:'Settings'}).click();await expect(settings.getByRole('switch',{name:'Analytics'})).not.toBeChecked();
 await settings.getByRole('button',{name:'Save'}).click();await expect(settings).toBeHidden();await expect(banner).toBeHidden();
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem(window.api.key)))).toEqual({version:1,value:['required']});
 expect(await page.evaluate(()=>window.api.events)).toEqual([['settings',true],['settings',false],['settings',true],['change',['required']],['settings',false],['decide',['required']]]);
 await page.evaluate(()=>window.api.remount());await expect(banner).toBeHidden();
 expect(await page.evaluate(()=>window.api.consent.getSnapshot())).toEqual({selection:['required'],draft:['required'],settings:false});
 await page.evaluate(()=>window.api.consent.update({version:2}));await expect(banner).toBeVisible();
 expect(await page.evaluate(()=>window.api.consent.getSnapshot())).toEqual({selection:null,draft:['required'],settings:false});
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem(window.api.key)))).toEqual({version:1,value:['required']});
});
test('controlled selection rejection does not persist or close settings; accepted choice does',async({page})=>{
 await page.evaluate(()=>window.api.consent.update({controlledSelection:true}));
 const banner=page.locator('.palm-ui-cookie-consent');await banner.getByRole('button',{name:'Settings'}).click();
 const settings=page.getByRole('dialog',{name:'Cookies'});await settings.getByRole('switch',{name:'Preferences'}).check();
 await settings.getByRole('button',{name:'Save'}).click();await expect(settings).toBeVisible();
 await expect(settings.getByRole('switch',{name:'Preferences'})).toBeChecked();
 expect(await page.evaluate(()=>window.api.consent.getSnapshot())).toEqual({selection:null,draft:['required','prefs'],settings:true});
 expect(await page.evaluate(()=>window.api.events)).toEqual([['settings',true],['change',['required','prefs']]]);
 expect(await page.evaluate(()=>localStorage.getItem(window.api.key))).toBeNull();
 await page.evaluate(()=>window.api.consent.update({onChange:value=>{window.api.events.push(['change',value]);window.api.consent.setSelection(value)}}));
 await settings.getByRole('button',{name:'Save'}).click();await expect(settings).toBeHidden();
 expect(await page.evaluate(()=>window.api.consent.getSnapshot().selection)).toEqual(['required','prefs']);
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem(window.api.key)))).toEqual({version:1,value:['required','prefs']});
 expect(await page.evaluate(()=>window.api.events)).toEqual([['settings',true],['change',['required','prefs']],['change',['required','prefs']],['settings',false],['decide',['required','prefs']]]);
});
test('unavailable storage, duplicate category validation and teardown are isolated',async({page})=>{
 await page.evaluate(()=>window.api.remount({storage:{getItem(){throw Error('denied')},setItem(){throw Error('denied')}}}));
 const banner=page.locator('.palm-ui-cookie-consent');await banner.getByRole('button',{name:'Accept all'}).click();await expect(banner).toBeHidden();
 expect(await page.evaluate(()=>window.api.consent.getSnapshot().selection)).toEqual(['required','prefs','analytics']);
 expect(await page.evaluate(()=>{try{window.api.consent.update({categories:[window.api.categories[0],window.api.categories[0]]});return false;}catch{return true;}})).toBe(true);
 await page.evaluate(()=>window.api.consent.openSettings());await expect(page.getByRole('dialog',{name:'Cookies'})).toBeVisible();
 await page.evaluate(()=>{window.api.consent.destroy();window.api.consent.destroy();});
 await expect(page.locator('dialog')).toHaveCount(0);await expect(page.locator('#keep')).toHaveText('Keep');
});

test('a synchronous policy replacement cannot persist a decision under the replacement version',async({page})=>{
 await page.evaluate(()=>window.api.consent.update({controlledSelection:true,onChange:value=>{window.api.consent.update({version:2,selection:value})}}));
 const banner=page.locator('.palm-ui-cookie-consent');await banner.getByRole('button',{name:'Settings'}).click();
 const dialog=page.getByRole('dialog',{name:'Cookies'});await dialog.getByRole('switch',{name:'Analytics'}).check();
 await dialog.getByRole('button',{name:'Save'}).click();
 expect(await page.evaluate(()=>localStorage.getItem(window.api.key))).toBeNull();
 expect(await page.evaluate(()=>window.api.events.some(e=>e[0]==='decide'))).toBe(false);
 await expect(dialog).toBeVisible();
});

test('an equivalent immutable category copy does not invalidate a controlled accepted decision',async({page})=>{
 await page.evaluate(()=>window.api.consent.update({controlledSelection:true,onChange:value=>window.api.consent.update({categories:window.api.categories.map(item=>({...item})),selection:value})}));
 await page.locator('.palm-ui-cookie-consent').getByRole('button',{name:'Settings'}).click();
 const dialog=page.getByRole('dialog',{name:'Cookies'});await dialog.getByRole('switch',{name:'Analytics'}).check();
 await dialog.getByRole('button',{name:'Save'}).click();await expect(dialog).toBeHidden();
 expect(await page.evaluate(()=>JSON.parse(localStorage.getItem(window.api.key)))).toEqual({version:1,value:['required','analytics']});
});

test('uncontrolled consent superseded by a subscriber is neither notified nor persisted',async({page})=>{
 await page.evaluate(()=>{
   const {consent}=window.api;let replaced=false;
   consent.subscribe(()=>{if(!replaced&&consent.getSnapshot().selection!==null){replaced=true;consent.setSelection(null);}});
 });
 const banner=page.locator('.palm-ui-cookie-consent');
 await banner.getByRole('button',{name:'Accept all'}).click();await expect(banner).toBeVisible();
 expect(await page.evaluate(()=>window.api.events)).toEqual([]);
 expect(await page.evaluate(()=>localStorage.getItem(window.api.key))).toBeNull();
 await banner.getByRole('button',{name:'Accept all'}).click();await expect(banner).toBeHidden();
 expect(await page.evaluate(()=>window.api.events.filter(e=>e[0]==='decide'))).toEqual([['decide',['required','prefs','analytics']]]);
});
test('storage adapter that changes policy during write does not close or report obsolete consent',async({page})=>{
 await page.evaluate(()=>{
  window.api.writes=[];
  window.api.remount({storage:{getItem(){return null},setItem(key,value){window.api.writes.push([key,JSON.parse(value)]);window.api.consent.update({version:2,selection:null})}}});
 });
 const banner=page.locator('.palm-ui-cookie-consent');
 await banner.getByRole('button',{name:'Settings'}).click();
 const dialog=page.getByRole('dialog',{name:'Cookies'});
 await dialog.getByRole('switch',{name:'Analytics'}).check();
 await dialog.getByRole('button',{name:'Save'}).click();
 await expect(dialog).toBeVisible();
 expect(await page.evaluate(()=>({writes:window.api.writes,state:window.api.consent.getSnapshot(),events:window.api.events}))).toEqual({
  writes:[['palm-consent-test',{version:1,value:['required','analytics']}]],
  state:{selection:null,draft:['required'],settings:true},
  events:[['settings',true],['change',['required','analytics']]]
 });
 await expect(dialog.getByRole('switch',{name:'Analytics'})).not.toBeChecked();
});

test('controlled settings require acknowledgement before opening and before discarding a draft',async({page})=>{
 await page.evaluate(()=>window.api.consent.update({controlledSettings:true}));
 const banner=page.locator('.palm-ui-cookie-consent'),settings=page.getByRole('dialog',{name:'Cookies'}),trigger=banner.getByRole('button',{name:'Settings'});
 await trigger.click();
 await expect(settings).toBeHidden();await expect(trigger).toHaveAttribute('aria-expanded','false');
 expect(await page.evaluate(()=>window.api.events)).toEqual([['settings',true]]);
 await page.evaluate(()=>window.api.consent.openSettings());
 await expect(settings).toBeVisible();await settings.getByRole('switch',{name:'Analytics'}).check();
 await page.keyboard.press('Escape');
 await expect(settings).toBeVisible();await expect(settings.getByRole('switch',{name:'Analytics'})).toBeChecked();
 expect(await page.evaluate(()=>window.api.events)).toEqual([['settings',true],['settings',false]]);
 expect(await page.evaluate(()=>window.api.consent.getSnapshot())).toEqual({selection:null,draft:['required','analytics'],settings:true});
 await page.evaluate(()=>window.api.consent.update({onSettingsChange:open=>{window.api.events.push(['settings',open]);if(open)window.api.consent.openSettings();else window.api.consent.closeSettings();}}));
 await page.keyboard.press('Escape');await expect(settings).toBeHidden();
 expect(await page.evaluate(()=>window.api.consent.getSnapshot())).toEqual({selection:null,draft:['required'],settings:false});
 expect(await page.evaluate(()=>window.api.events)).toEqual([['settings',true],['settings',false],['settings',false]]);
 expect(await page.evaluate(()=>localStorage.getItem(window.api.key))).toBeNull();
});
