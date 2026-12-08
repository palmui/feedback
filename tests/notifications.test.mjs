import assert from 'node:assert/strict';
import test from 'node:test';
import { createPalmNotifier } from '../dist/notifications.js';

test('decorates all tones, preserves options and prevents HTML interpretation', () => {
  const tones = ['simple','success','info','warning','error'];
  const engine = Object.fromEntries(tones.map(tone => [tone, options => ({ tone, options })]));
  let destroys = 0, clears = 0;
  Object.assign(engine, { destroy() { destroys++; }, removeAll() { clears++; } });
  const notifier = createPalmNotifier(engine);
  const input = Object.freeze({message:'<b>text</b>', classes:'custom palm-ui-notification', duration:1000, allowHtml:true});
  for (const tone of tones) assert.deepEqual(notifier.show(tone, input), {
    tone, options:{...input, classes:'palm-ui-notification custom', allowHtml:false},
  });
  assert.throws(() => notifier.show('destroy', input), /Unknown/);
  assert.throws(() => createPalmNotifier(engine), /already owned/);
  notifier.removeAll();
  assert.equal(clears, 1);
  notifier.destroy(); notifier.destroy();
  assert.equal(destroys, 1);
  assert.throws(() => notifier.show('success', input), /destroyed/);
  assert.throws(() => notifier.removeAll(), /destroyed/);
});
