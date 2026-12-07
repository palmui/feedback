import {test,expect} from '@playwright/test';
test.beforeEach(async({page})=>{await page.goto('/tests/browser/poll.html');await expect(page.locator('body')).toHaveAttribute('data-ready','true');});
test('uncontrolled voting emits once and moves focus to results with exact percentages',async({page})=>{
  const one=page.getByRole('button',{name:'One',exact:true});await one.focus();await page.keyboard.press('Enter');
  const results=page.getByRole('group',{name:'Results',exact:true});await expect(results).toBeFocused();
  await expect(results.locator('.palm-ui-poll__percent')).toHaveText(['34%','33%','33%']);
  await expect(results.locator('[data-selected]')).toHaveCount(1);
  expect(await page.evaluate(()=>window.api.events)).toEqual([['change','one'],['vote','one']]);
  await page.evaluate(()=>window.api.binding.update({modelValue:null}));
  await expect(one).toBeFocused();
  await page.evaluate(()=>window.api.binding.destroy());await expect(page.locator('.palm-ui-poll')).toHaveCount(0);
  await expect(page.locator('#keep')).toHaveText('Keep');
});
test('controlled vote remains uncommitted; pending and disabled prevent activation',async({page})=>{
  await page.evaluate(()=>window.api.binding.update({modelValue:null,pending:true}));
  const one=page.getByRole('button',{name:'One',exact:true});await one.focus();await page.keyboard.press('Enter');
  expect(await page.evaluate(()=>window.api.events)).toEqual([]);
  await expect(page.getByRole('button',{name:'Three',exact:true})).toBeDisabled();
  await page.evaluate(()=>window.api.binding.update({pending:false}));
  await one.focus();await page.keyboard.press('Enter');
  expect(await page.evaluate(()=>window.api.events)).toEqual([['change','one'],['vote','one']]);
  await expect(one).toBeFocused();
  await page.evaluate(()=>window.api.binding.update({modelValue:'one'}));
  await expect(page.getByRole('group',{name:'Results',exact:true})).toBeFocused();
});
