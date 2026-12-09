import {test,expect} from './coverage-fixture.mjs';
test.beforeEach(async({page})=>{await page.goto('/tests/browser/poll.html');await expect(page.locator('body')).toHaveAttribute('data-ready','true');});
test('uncontrolled voting emits once and moves focus to results with exact percentages',async({page})=>{
  const one=page.getByRole('button',{name:'One',exact:true});await one.focus();await page.keyboard.press('Enter');
  const results=page.getByRole('group',{name:'Results',exact:true});await expect(results).toBeFocused();
  await expect(results.locator('.palm-ui-poll__percent')).toHaveText(['34%','33%','33%']);
  await expect(results.locator('[data-selected]')).toHaveCount(1);
  await expect(results.locator('[data-selected] .palm-ui-poll__label')).toHaveText('One');
  await expect(results.locator('[data-selected] .palm-ui-poll__sr-only')).toHaveText('Your vote');
  await expect(results.locator('.palm-ui-poll__footer')).toHaveText('Total 3');
  expect(await results.locator('.palm-ui-poll__bar').evaluateAll(nodes=>nodes.map(node=>Number(node.style.getPropertyValue('--palm-ui-poll-share'))))).toEqual([1/3,1/3,1/3]);
  expect(await page.evaluate(()=>window.api.binding.voted)).toBe('one');
  await expect(page.locator('.palm-ui-poll__vote')).toHaveCount(0);
  expect(await page.evaluate(()=>window.api.events)).toEqual([['change','one'],['vote','one']]);
  await page.evaluate(()=>window.api.binding.update({modelValue:null}));
  await expect(one).toBeFocused();
  await page.evaluate(()=>window.api.binding.destroy());await expect(page.locator('.palm-ui-poll')).toHaveCount(0);
  await expect(page.locator('#keep')).toHaveText('Keep');
});
test('controlled vote remains uncommitted; pending and disabled prevent activation',async({page})=>{
  await page.evaluate(()=>window.api.binding.update({modelValue:null,pending:true}));
  const one=page.getByRole('button',{name:'One',exact:true}),three=page.getByRole('button',{name:'Three',exact:true});
  await expect(one).toHaveAttribute('aria-disabled','true');
  await expect(page.getByRole('status')).toHaveText('Sending');
  // Pending is an ARIA gate, not native disabled; invoke a real DOM click.
  expect(await one.evaluate(button=>button.disabled)).toBe(false);
  await one.focus();await expect(one).toBeFocused();await page.keyboard.press('Enter');
  await one.evaluate(button=>button.click());
  expect(await page.evaluate(()=>({events:window.api.events,voted:window.api.binding.voted}))).toEqual({events:[],voted:null});
  await page.evaluate(()=>window.api.binding.update({pending:false}));
  await expect(one).not.toHaveAttribute('aria-disabled');
  await expect(three).toBeDisabled();
  await three.evaluate(button=>button.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true})));
  await page.evaluate(()=>window.api.binding.update({disabled:true}));
  await expect(one).toBeDisabled();
  await one.evaluate(button=>button.dispatchEvent(new MouseEvent('click',{bubbles:true,cancelable:true})));
  expect(await page.evaluate(()=>({events:window.api.events,voted:window.api.binding.voted}))).toEqual({events:[],voted:null});
  await page.evaluate(()=>window.api.binding.update({disabled:false}));
  await one.focus();await page.keyboard.press('Enter');
  expect(await page.evaluate(()=>window.api.events)).toEqual([['change','one'],['vote','one']]);
  await expect(one).toBeFocused();
  expect(await page.evaluate(()=>window.api.binding.voted)).toBe(null);
  await page.evaluate(()=>window.api.binding.update({modelValue:'one'}));
  await expect(page.getByRole('group',{name:'Results',exact:true})).toBeFocused();
  expect(await page.evaluate(()=>({events:window.api.events,voted:window.api.binding.voted}))).toEqual({events:[['change','one'],['vote','one']],voted:'one'});
});

test('duplicate poll options are rejected atomically without replacing the existing vote controls',async({page})=>{
 const result=await page.evaluate(()=>{
   const {binding,options}=window.api;
   const controls=[...binding.element.querySelectorAll('button')],markup=binding.element.outerHTML;
   controls[1].focus();
   let error;
   try{binding.update({question:'Rejected',options:[options[0],{...options[0],label:'Duplicate'}]})}catch(cause){error=cause.message}
   const current=[...binding.element.querySelectorAll('button')];
   return {error,same:current.length===controls.length&&current.every((node,i)=>node===controls[i]),sameMarkup:binding.element.outerHTML===markup,focused:document.activeElement===controls[1],voted:binding.voted};
 });
 expect(result).toEqual({error:'Invalid or duplicate poll option ID',same:true,sameMarkup:true,focused:true,voted:null});
 await page.getByRole('button',{name:'One',exact:true}).click();
 await expect(page.getByRole('group',{name:'Results',exact:true})).toBeVisible();
 expect(await page.evaluate(()=>window.api.events)).toEqual([['change','one'],['vote','one']]);
});

test('showResults does not imply a vote and exact totals survive the renderer boundary',async({page})=>{
 const result=await page.evaluate(()=>{
  const {binding}=window.api,n=Number.MAX_SAFE_INTEGER,observed=[];
  binding.update({options:[{id:'one',label:'One',votes:n},{id:'two',label:'Two',votes:n-1}],showResults:true,
   renderFooter(context){observed.push({total:context.total,exact:String(context.totalExact),formatted:context.formattedTotal});return context.formattedTotal;}});
  return {observed,voted:binding.voted,events:window.api.events};
 });
 expect(result).toEqual({observed:[{total:Number(18014398509481981n),exact:'18014398509481981',formatted:'18,014,398,509,481,981'}],voted:null,events:[]});
 const results=page.getByRole('group',{name:'Results',exact:true});
 await expect(results.locator('.palm-ui-poll__percent')).toHaveText(['50%','50%']);
 await expect(results.locator('[data-selected]')).toHaveCount(0);
 await expect(results.locator('.palm-ui-poll__footer')).toHaveText('18,014,398,509,481,981');
 await expect(page.locator('.palm-ui-poll__vote')).toHaveCount(0);
});
