import test from 'node:test';
import assert from 'node:assert/strict';
import { createRouteProgressController } from '../dist/index.js';

function scheduler() {
  const pending = new Set(), jobs = [];
  return { pending, jobs, schedule(callback, delay) {
    const job = { callback, delay };
    jobs.push(job); pending.add(job);
    return () => { pending.delete(job); };
  }, fire() {
    assert.equal(pending.size, 1);
    const job = pending.values().next().value;
    pending.delete(job); job.callback();
  } };
}
const state = (active, shown, value) => ({ active, shown, value });

test('route progress has stable immutable SSR snapshots and handles authoritative values before connection', () => {
  const timing = scheduler();
  const p = createRouteProgressController({}, timing.schedule), observed = [];
  const stop = p.subscribe(() => observed.push(p.getSnapshot()));
  try {
    const initial = p.getSnapshot();
    assert.deepEqual(initial, state(false, false, 100));
    assert.ok(Object.isFrozen(initial));
    p.finish(); p.configure({});
    assert.equal(p.getSnapshot(), initial);
    p.configure({ active: true, delay: 0, value: 0 });
    assert.deepEqual(p.getSnapshot(), state(true, true, 0));
    for (const [value, expected] of [[-1, 0], [101, 100], [NaN, 8], [Infinity, 8], [-Infinity, 8], [undefined, 8], [50, 50]]) {
      p.configure({ value }); assert.deepEqual(p.getSnapshot(), state(true, true, expected));
      assert.ok(Object.isFrozen(p.getSnapshot()));
    }
    p.finish();
    assert.deepEqual(p.getSnapshot(), initial);
    assert.deepEqual(observed, [state(true, true, 0), state(true, true, 100), state(true, true, 8), state(true, true, 50), initial]);
    assert.deepEqual(timing.jobs, []);
    p.destroy(); assert.throws(() => p.subscribe(() => {}), /destroyed/);
  } finally { stop(); p.destroy(); }
});

test('route progress captures initial settings and never replaces an existing reveal timer for another explicit value', () => {
  const timing = scheduler(), options = { active: true, delay: 125, value: 100 };
  const p = createRouteProgressController(options, timing.schedule), observed = [];
  const stop = p.subscribe(() => observed.push(p.getSnapshot()));
  try {
    assert.deepEqual(p.getSnapshot(), state(true, false, 100));
    options.delay = 999; options.value = 25;
    p.connect(); p.connect(); p.start();
    assert.deepEqual(timing.jobs.map(job => job.delay), [125]);
    assert.deepEqual(p.getSnapshot(), state(true, false, 100));
    p.configure({ value: 60 }); p.configure({ value: 60 });
    assert.deepEqual(timing.jobs.map(job => job.delay), [125]);
    p.configure({ delay: 200 });
    assert.deepEqual(timing.jobs.map(job => job.delay), [125, 200]);
    assert.deepEqual([...timing.pending], [timing.jobs[1]]);
    p.configure({ value: 100 });
    p.finish();
    assert.deepEqual(p.getSnapshot(), state(false, false, 100));
    assert.equal(timing.pending.size, 0);
    assert.deepEqual(observed, [state(true, false, 60), state(true, false, 100), state(false, false, 100)]);
  } finally { stop(); p.destroy(); }
});

test('route reveal and finish durations use independent defaults, clamp and honor changed settings', () => {
  for (const [delay, expected] of [[undefined, 150], [NaN, 150], [Infinity, 150], [-Infinity, 150], ['10', 150], [-10, 0], [0, 0], [0.5, 0.5], [2147483648, 2147483647]]) {
    const timing = scheduler();
    const p = createRouteProgressController({ active: true, value: 25, delay }, timing.schedule);
    try {
      assert.deepEqual(p.getSnapshot(), state(true, expected === 0, 25));
      p.connect();
      assert.deepEqual(timing.jobs.map(job => job.delay), expected ? [expected] : []);
      if (expected) timing.fire();
      assert.deepEqual(p.getSnapshot(), state(true, true, 25));
      p.finish();
      assert.deepEqual(timing.jobs.at(-1).delay, 220);
      p.configure({ finishDelay: 40 });
      assert.deepEqual([...timing.pending].map(job => job.delay), [40]);
      p.configure({ finishDelay: -1 });
      assert.deepEqual([...timing.pending].map(job => job.delay), [0]);
      timing.fire();
      assert.deepEqual(p.getSnapshot(), state(false, false, 100));
    } finally { p.destroy(); }
  }
});

test('automatic progress advances monotonically, stops scheduling near its ceiling and resets for the next activation', () => {
  const timing = scheduler();
  const p = createRouteProgressController({ active: true, delay: 0 }, timing.schedule);
  try {
    assert.deepEqual(p.getSnapshot(), state(true, true, 8));
    p.connect(); timing.fire();
    const advanced = p.getSnapshot(); assert.ok(advanced.value > 8);
    p.start(); p.configure({});
    assert.equal(p.getSnapshot(), advanced);
    assert.equal(timing.pending.size, 1);
    let previous = advanced.value;
    for (let i = 0; i < 300 && timing.pending.size; i++) {
      timing.fire();
      const current = p.getSnapshot().value;
      assert.ok(current > previous && current <= 92);
      previous = current;
    }
    assert.ok(previous > 91.999);
    assert.equal(timing.pending.size, 0);
    p.finish(); p.start();
    assert.deepEqual(p.getSnapshot(), state(true, true, 8));
    assert.equal(timing.pending.size, 1);
  } finally { p.destroy(); }
});

test('route observers replacing timing during activation, reveal or a tick leave exactly one live task', () => {
  for (const phase of ['activation', 'reveal', 'tick']) {
    const timing = scheduler();
    const p = createRouteProgressController({ delay: 100 }, timing.schedule);
    p.connect();
    let changed = false;
    const stop = p.subscribe(() => {
      const s = p.getSnapshot();
      if (!changed && s.active && (phase === 'activation' || (phase === 'reveal' && s.shown) || (phase === 'tick' && s.shown && s.value > 8))) {
        changed = true; p.configure({ finishDelay: 333 });
      }
    });
    try {
      p.start();
      assert.deepEqual(timing.jobs.map(job => job.delay), [100]);
      timing.fire();
      assert.deepEqual(timing.jobs.map(job => job.delay), [100, 180]);
      timing.fire();
      assert.deepEqual(timing.jobs.map(job => job.delay), [100, 180, 180]);
      assert.equal(changed, true);
      assert.equal(timing.pending.size, 1);
      p.finish();
      assert.deepEqual([...timing.pending].map(job => job.delay), [333]);
    } finally { stop(); p.destroy(); }
    assert.equal(timing.pending.size, 0);
  }
});

test('the default scheduler cancels actual timers on finish and disposal', t => {
  const pending = new Map(); let serial = 0;
  t.mock.method(globalThis, 'setTimeout', (callback, delay) => {
    const id = ++serial; pending.set(id, { callback, delay }); return id;
  });
  t.mock.method(globalThis, 'clearTimeout', id => { pending.delete(id); });
  const p = createRouteProgressController({ active: true });
  try {
    assert.equal(pending.size, 0);
    p.connect(); assert.deepEqual([...pending.values()].map(task => task.delay), [150]);
    p.finish(); assert.equal(pending.size, 0);
    p.start(); assert.equal(pending.size, 1);
    p.destroy(); assert.equal(pending.size, 0);
  } finally { p.destroy(); }
});
