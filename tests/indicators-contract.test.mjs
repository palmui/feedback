import test from 'node:test';
import assert from 'node:assert/strict';
import { progressValue, spinnerDelay, spinnerDuration, createSpinnerController } from '../dist/index.js';

const empty = { limit: 100, bounded: undefined, ratio: 0, buffered: undefined, parts: 10, filled: 0, percent: '0%' };

test('progress defaults to indeterminate and normalizes finite bounds, buffer and fractional segment counts', () => {
  assert.deepEqual(progressValue(), empty);
  for (const max of [NaN, Infinity, -Infinity, -10, 0]) {
    assert.deepEqual(progressValue({ value: 25, max }), { ...empty, bounded: 25, ratio: 0.25, filled: 3, percent: '25%' });
  }
  for (const value of [NaN, Infinity, -Infinity, null]) assert.deepEqual(progressValue({ value, buffer: 80 }), empty);
  for (const buffer of [NaN, Infinity, -Infinity, undefined]) {
    assert.deepEqual(progressValue({ value: 25, buffer }), { ...empty, bounded: 25, ratio: 0.25, filled: 3, percent: '25%' });
  }
  assert.equal(progressValue({ value: 0, buffer: 0 }).buffered, 0);
  assert.equal(progressValue({ value: 25, buffer: -100 }).buffered, 0.25);
  assert.equal(progressValue({ value: 25, buffer: 150 }).buffered, 1);
  for (const [segments, parts] of [[-1, 2], [0, 2], [1, 2], [2.4, 2], [2.5, 3], [39.6, 40], [100, 40], [NaN, 10]]) {
    assert.deepEqual(progressValue({ value: 50, segments }), { ...empty, bounded: 50, ratio: 0.5, parts, filled: Math.ceil(parts / 2), percent: '50%' });
  }
});

test('spinner timing handles default, fractional, invalid and extreme inputs', () => {
  for (const value of [undefined, NaN, -Infinity, Infinity, -1, 0, '10']) assert.equal(spinnerDelay(value), 0);
  assert.equal(spinnerDelay(0.5), 0.5);
  assert.equal(spinnerDelay(2147483647), 2147483647);
  assert.equal(spinnerDelay(2147483648), 2147483647);
  for (const speed of [undefined, NaN, -Infinity, Infinity, -1, 0, Number.MIN_VALUE]) assert.equal(spinnerDuration(speed), 1);
  assert.equal(spinnerDuration(0.25), 4);
  assert.equal(spinnerDuration(4), 0.25);
});

function scheduler() {
  const jobs = [];
  return { jobs, schedule(callback, delay) {
    const job = { callback, delay, canceled: false };
    jobs.push(job);
    return () => { job.canceled = true; };
  } };
}

test('spinner captures initial options, retains stable frozen snapshots and never schedules before connecting', () => {
  const timing = scheduler();
  const initial = { delay: 100 };
  const spinner = createSpinnerController(initial, timing.schedule);
  const seen = [];
  const stop = spinner.subscribe(() => seen.push(spinner.getSnapshot()));
  try {
    const snapshot = spinner.getSnapshot();
    assert.deepEqual(snapshot, { visible: false });
    assert.ok(Object.isFrozen(snapshot));
    initial.delay = 500;
    spinner.restart();
    assert.equal(spinner.getSnapshot(), snapshot);
    assert.deepEqual(timing.jobs, []);
    spinner.configure({ active: true });
    assert.deepEqual(timing.jobs, []);
    spinner.connect();
    assert.deepEqual(timing.jobs.map(job => job.delay), [100]);
    spinner.configure({ delay: 200 });
    assert.deepEqual(timing.jobs.map(job => job.delay), [100, 200]);
    assert.equal(timing.jobs[0].canceled, true);
    timing.jobs[1].callback();
    assert.deepEqual(seen, [{ visible: true }]);
    assert.ok(Object.isFrozen(spinner.getSnapshot()));
    spinner.configure({ active: false, delay: 0 });
    assert.deepEqual(seen, [{ visible: true }, { visible: false }]);
    spinner.configure({ active: true });
    assert.deepEqual(seen, [{ visible: true }, { visible: false }, { visible: true }]);
    assert.equal(timing.jobs.length, 2);
    spinner.destroy();
    assert.throws(() => spinner.subscribe(() => {}), /destroyed/);
  } finally { stop(); spinner.destroy(); }
  const immediate = createSpinnerController();
  const disabled = createSpinnerController({ active: false });
  try {
    assert.deepEqual(immediate.getSnapshot(), { visible: true });
    assert.deepEqual(disabled.getSnapshot(), { visible: false });
  } finally { immediate.destroy(); disabled.destroy(); }
});

test('spinner reentrant delay replacement schedules only the latest delay', () => {
  const timing = scheduler();
  const spinner = createSpinnerController({}, timing.schedule);
  spinner.connect();
  const stop = spinner.subscribe(() => {
    if (!spinner.getSnapshot().visible) spinner.configure({ delay: 200 });
  });
  try {
    spinner.configure({ delay: 100 });
    assert.deepEqual(timing.jobs.map(job => job.delay), [200]);
    assert.deepEqual(spinner.getSnapshot(), { visible: false });
    timing.jobs[0].callback();
    assert.deepEqual(spinner.getSnapshot(), { visible: true });
  } finally { stop(); spinner.destroy(); }
});

test('default spinner scheduler releases pending timers when disabled or destroyed', t => {
  const pending = new Map();
  let serial = 0;
  t.mock.method(globalThis, 'setTimeout', (callback, delay) => {
    const id = ++serial; pending.set(id, { callback, delay }); return id;
  });
  t.mock.method(globalThis, 'clearTimeout', id => { pending.delete(id); });
  const spinner = createSpinnerController({ delay: 100 });
  try {
    assert.equal(pending.size, 0);
    spinner.connect();
    assert.deepEqual([...pending.values()].map(task => task.delay), [100]);
    spinner.configure({ active: false });
    assert.equal(pending.size, 0);
    spinner.configure({ active: true });
    assert.equal(pending.size, 1);
    spinner.destroy();
    assert.equal(pending.size, 0);
  } finally { spinner.destroy(); }
});
