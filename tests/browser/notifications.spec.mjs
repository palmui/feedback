import { test, expect } from './coverage-fixture.mjs';

test.beforeEach(async ({ page }) => {
  await page.goto('/tests/browser/notifications.html');
  await expect(page.locator('body')).toHaveAttribute('data-ready', 'true');
});
test.afterEach(async ({ page }) => {
  await page.evaluate(() => window.api?.destroy());
});

test('Palm notifier applies its text-only and theme contracts to real engine handles for every tone', async ({ page }) => {
  const tones = ['simple', 'success', 'info', 'warning', 'error'];
  const result = await page.evaluate(tones => {
    const { a } = window.api;
    const records = [];
    for (const tone of tones) {
      const options = Object.freeze({
        message: '<b>' + tone + '</b>',
        classes: 'fixture-toast palm-ui-notification fixture-toast',
        allowHtml: true, duration: 0,
      });
      const handle = a.show(tone, options);
      records.push({
        callerHtml: options.allowHtml,
        callerClasses: options.classes,
        renderedHtml: handle.options.allowHtml,
        themed: handle.element.classList.contains('palm-ui-notification'),
        custom: handle.element.classList.contains('fixture-toast'),
      });
    }
    return records;
  }, tones);
  expect(result).toEqual(tones.map(() => ({
    callerHtml: true, callerClasses: 'fixture-toast palm-ui-notification fixture-toast',
    renderedHtml: false, themed: true, custom: true,
  })));
  const notices = page.locator('.notify.palm-ui-notification.fixture-toast');
  await expect(notices).toHaveCount(5);
  for (const tone of tones) {
    await expect(notices.filter({ hasText: '<b>' + tone + '</b>' })).toBeVisible();
  }
  await expect(notices.locator('b')).toHaveCount(0);
  await page.evaluate(() => window.api.a.removeAll());
  await expect(notices).toHaveCount(0);
});

test('adapter owns one notifier and removes only its notifications; destruction is terminal', async ({ page }) => {
  const checks = await page.evaluate(() => {
    const { a, b, engineA, createPalmNotifier } = window.api;
    let duplicate, badTone;
    try { createPalmNotifier(engineA); } catch (error) { duplicate = error.message; }
    try { a.show('invalid', { message: 'Unexpected' }); } catch (error) { badTone = error instanceof TypeError; }
    a.show('success', { message: 'Owned A', duration: 0 });
    b.show('info', { message: 'Owned B', duration: 0 });
    return { duplicate, badTone };
  });
  expect(checks).toEqual({ duplicate: 'Notifier is already owned', badTone: true });
  const a = page.locator('.notify.palm-ui-notification').filter({ hasText: 'Owned A' });
  const b = page.locator('.notify.palm-ui-notification').filter({ hasText: 'Owned B' });
  await expect(a).toBeVisible();
  await expect(b).toBeVisible();
  const originalA=await a.elementHandle(),originalB=await b.elementHandle();
  try{
  await page.evaluate(() => window.api.a.removeAll());
  await expect(a).toHaveCount(0);
  expect(await originalA.evaluate(node=>node.isConnected)).toBe(false);
  await expect(b).toBeVisible();
  expect(await b.evaluate((node,initial)=>node===initial,originalB)).toBe(true);
  await page.evaluate(() => window.api.a.show('error', { message: 'Owned A', duration: 0 }));
  await expect(a).toBeVisible();
  const destroyed = await page.evaluate(() => {
    const { a } = window.api;
    a.destroy(); a.destroy();
    return ['show', 'removeAll'].map(method => {
      try { method === 'show' ? a.show('simple', { message: 'Unexpected' }) : a.removeAll(); }
      catch (error) { return error.message; }
      return null;
    });
  });
  expect(destroyed).toEqual(['Notifier is destroyed', 'Notifier is destroyed']);
  await expect(a).toHaveCount(0);
  await expect(b).toBeVisible();
  expect(await b.evaluate((node,initial)=>node===initial,originalB)).toBe(true);
  await b.getByRole('button', { name: 'Close notification' }).click();
  await expect(b).toHaveCount(0);
  expect(await originalB.evaluate(node=>node.isConnected)).toBe(false);
  await expect(page.locator('#keep')).toHaveText('Caller content');
  }finally{await originalA.dispose();await originalB.dispose();}
});
