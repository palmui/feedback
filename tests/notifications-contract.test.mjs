import test from 'node:test';
import assert from 'node:assert/strict';
import { createPalmNotifier } from '../dist/notifications.js';

function fixture() {
  const calls = [];
  const engine = {
    simple(options) { calls.push(options); return options; },
    success() {}, info() {}, warning() {}, error() {}, removeAll() {}, destroy() {},
  };
  return { engine, calls };
}

test('notifier normalizes whitespace and missing classes while preserving text-only forwarding', () => {
  const { engine, calls } = fixture();
  const notifier = createPalmNotifier(engine);
  try {
    for (const classes of [undefined, '', ' \t\n ', 'palm-ui-notification']) {
      const input = Object.freeze({ message: 'A & B', classes });
      assert.deepEqual(notifier.show('simple', input), { message: 'A & B', classes: 'palm-ui-notification', allowHtml: false });
    }
    assert.deepEqual(notifier.show('simple', { message: 'Text', classes: 'custom\tmenu\ncustom palm-ui-notification' }), { message: 'Text', classes: 'palm-ui-notification custom menu', allowHtml: false });
    assert.equal(calls.length, 5);
  } finally { notifier.destroy(); }
});

test('notifier ownership is terminal and engine identities remain independent', () => {
  const { engine: first } = fixture(), { engine: second } = fixture();
  const a = createPalmNotifier(first), b = createPalmNotifier(second);
  try {
    a.destroy();
    assert.throws(() => createPalmNotifier(first), /already owned/);
    assert.throws(() => createPalmNotifier(second), /already owned/);
    assert.deepEqual(b.show('simple', { message: 'Still active' }), { message: 'Still active', classes: 'palm-ui-notification', allowHtml: false });
  } finally { a.destroy(); b.destroy(); }
});
