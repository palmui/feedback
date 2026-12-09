import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sameConsentCategories, sameConsentSelection, normalizeConsentSelection, parseConsentSelection, serializeConsentSelection,
  checklistProgress, toggleChecklistItem, toggleTimelineKey, tourIndex, tourPadding, tourPosition, notificationCount,
  parseTimelineDate, groupTimelineEvents,
} from '../dist/index.js';

const policy = Object.freeze([
  Object.freeze({ id: 'required', label: 'Required', required: true }),
  Object.freeze({ id: 'statistics', label: 'Statistics', description: 'Usage data' }),
  Object.freeze({ id: 'optional', label: 'Optional', required: false }),
]);

test('consent policy equality distinguishes identity, descriptions, order and obligations', () => {
  assert.equal(sameConsentCategories(policy, policy), true);
  assert.equal(sameConsentCategories(policy, policy.map(category => ({ ...category, description: category.description ?? '', required: Boolean(category.required) }))), true);
  for (const changed of [
    policy.slice(1), [...policy].reverse(),
    [{ ...policy[0], id: 'new' }, ...policy.slice(1)],
    [policy[0], { ...policy[1], description: 'Different purpose' }, policy[2]],
    [policy[0], { ...policy[1], required: true }, policy[2]],
  ]) assert.equal(sameConsentCategories(policy, changed), false);
  assert.equal(sameConsentCategories(policy.slice(0, 2), policy), false);
  assert.equal(sameConsentCategories([], policy), false);
  assert.equal(sameConsentSelection(null, null), true);
  assert.equal(sameConsentSelection(null, []), false);
  assert.equal(sameConsentSelection([], null), false);
  assert.equal(sameConsentSelection([], []), true);
  assert.equal(sameConsentSelection(['required'], []), false);
  assert.equal(sameConsentSelection([], ['required']), false);
  assert.equal(sameConsentSelection(['required'], ['required', 'optional']), false);
  assert.equal(sameConsentSelection(['required', 'optional'], ['optional', 'required']), false);
  assert.equal(sameConsentSelection(['required'], ['optional']), false);
});

test('consent storage distinguishes no decision from a required-only decision and checks exact policy version', () => {
  assert.equal(parseConsentSelection(null, '2', policy), null);
  for (const text of ['null', '[]', '{}', '{"version":2}', '{"version":"2","value":null}', '{"version":"2","value":"optional"}', '{"version":"2","value":[false]}']) {
    assert.equal(parseConsentSelection(text, '2', policy), null, text);
  }
  assert.equal(parseConsentSelection('{"version":2,"value":[]}', '2', policy), null);
  assert.deepEqual(parseConsentSelection('{"version":"2","value":[]}', '2', policy), ['required']);
  const selection = Object.freeze(['optional', 'statistics', 'optional', 'removed']);
  assert.deepEqual(JSON.parse(serializeConsentSelection('2', selection)), { version: '2', value: ['optional', 'statistics', 'removed'] });
  assert.deepEqual(normalizeConsentSelection(policy, new Set(selection)), ['required', 'statistics', 'optional']);
  assert.deepEqual(normalizeConsentSelection(policy, []), ['required']);
  assert.deepEqual(normalizeConsentSelection([], selection), []);
  assert.deepEqual(selection, ['optional', 'statistics', 'optional', 'removed']);
});

test('checklist counts required completion and finds the first incomplete expandable task', () => {
  const items = Object.freeze([
    Object.freeze({ id: 'plain', title: 'Plain task' }),
    Object.freeze({ id: 'completed', title: 'Completed', done: true, description: 'Already done' }),
    Object.freeze({ id: 'optional', title: 'Optional', optional: true, secondaryAction: { label: 'More' } }),
    Object.freeze({ id: 'action', title: 'Action', action: { label: 'Start' } }),
  ]);
  const external = Object.freeze(['retired', 'retired']);
  const state = checklistProgress(items, external);
  assert.deepEqual([...state.completeIds], ['retired', 'completed']);
  assert.deepEqual({ count: state.count, total: state.total, firstIncomplete: state.firstIncomplete, complete: state.complete }, { count: 1, total: 3, firstIncomplete: 'optional', complete: false });
  const next = checklistProgress(items, ['optional', 'plain']);
  assert.equal(next.firstIncomplete, 'action');
  const complete = checklistProgress(items, ['plain', 'action', 'optional']);
  assert.equal(complete.complete, true);
  assert.equal(complete.count, 3);
  assert.equal(complete.firstIncomplete, undefined);
  assert.equal(checklistProgress([], []).complete, true);
  assert.deepEqual(toggleChecklistItem(external, 'plain', true), ['retired', 'plain']);
  assert.deepEqual(toggleChecklistItem(['retired', 'plain'], 'plain', false), ['retired']);
  assert.deepEqual(toggleChecklistItem(['retired'], 'unknown', false), ['retired']);
  assert.deepEqual(toggleTimelineKey(['a', 'a', 'b'], 'c'), ['a', 'b', 'c']);
  assert.deepEqual(toggleTimelineKey(['a', 'a', 'b'], 'a'), ['b']);
});

test('tour navigation and padding handle fractional and nonfinite inputs independently', () => {
  for (const [step, count, expected] of [[-1, 4, 0], [1.9, 4, 1], [4, 2.9, 1], [Infinity, 4, 0], [1, Infinity, -1], [0, -3, -1], [0, 0.9, -1]]) {
    assert.equal(tourIndex(step, count), expected);
  }
  for (const [value, expected] of [[-1, 0], [0, 0], [7.5, 7.5], [48, 48], [49, 48], [NaN, 8], [Infinity, 8], [-Infinity, 8]]) {
    assert.equal(tourPadding(value), expected);
  }
});

test('tour placement prefers space below, flips above and clamps to an offset visual viewport', () => {
  const viewport = { left: 40, top: 30, width: 400, height: 300 }, card = { width: 120, height: 80 };
  const target = { left: 100, top: 70, width: 50, height: 30 };
  assert.deepEqual(tourPosition(target, card, viewport), { x: 100, y: 120 });
  assert.deepEqual(tourPosition(target, card, viewport, 0), { x: 100, y: 112 });
  assert.deepEqual(tourPosition({ ...target, left: 30 }, card, viewport), { x: 52, y: 120 });
  assert.deepEqual(tourPosition({ ...target, left: 390, top: 280 }, card, viewport), { x: 308, y: 180 });
  for (const outside of [{ ...target, left: -10 }, { ...target, left: 440 }, { ...target, top: 0 }, { ...target, top: 330 }]) {
    assert.equal(tourPosition(outside, card, viewport), undefined);
  }
  for (const invalid of [{ ...target, width: 0 }, { ...target, height: -1 }, { ...target, top: NaN }]) assert.equal(tourPosition(invalid, card, viewport), undefined);
  assert.equal(tourPosition(target, { ...card, width: -1 }, viewport), undefined);
  assert.equal(tourPosition(target, { ...card, height: -1 }, viewport), undefined);
  assert.equal(tourPosition(target, card, { ...viewport, width: 0 }), undefined);
  assert.equal(tourPosition(target, card, { ...viewport, height: 0 }), undefined);
  assert.deepEqual(tourPosition(target, { width: 500, height: 400 }, viewport), { x: 52, y: 42 });
});

test('notification counts keep zero, floor unread totals and overflow only beyond the normalized limit', () => {
  for (const count of [NaN, Infinity, -Infinity, -1, 0, 0.9]) assert.deepEqual(notificationCount(count), { unread: 0, limit: 99, badge: '0' });
  assert.deepEqual(notificationCount(99.9), { unread: 99, limit: 99, badge: '99' });
  assert.deepEqual(notificationCount(100), { unread: 100, limit: 99, badge: '99+' });
  assert.deepEqual(notificationCount(5.9, 4.9), { unread: 5, limit: 4, badge: '4+' });
  assert.deepEqual(notificationCount(2, 0), { unread: 2, limit: 1, badge: '1+' });
  assert.deepEqual(notificationCount(2, NaN), { unread: 2, limit: 99, badge: '2' });
});

test('timeline merges nonadjacent events on the same local date without reordering groups or events', () => {
  const items = Object.freeze([
    Object.freeze({ id: 'today-a', title: 'A', date: '2024-03-10T07:15:00Z' }),
    Object.freeze({ id: 'yesterday', title: 'B', date: '2024-03-10T04:30:00Z' }),
    Object.freeze({ id: 'today-b', title: 'C', date: '2024-03-11T03:30:00Z' }),
    Object.freeze({ id: 'undated', title: 'D' }),
    Object.freeze({ id: 'invalid', title: 'E', date: 'invalid' }),
  ]);
  const options = { locale: 'en-US', timeZone: 'America/New_York', now: '2024-03-10T12:00:00Z' };
  const groups = [...groupTimelineEvents(items, { ...options, groupByDay: true }).values()];
  assert.deepEqual(groups.map(group => group.label), ['today', 'yesterday', '']);
  assert.deepEqual(groups.map(group => group.entries.map(entry => entry.item.id)), [['today-a', 'today-b'], ['yesterday'], ['undated', 'invalid']]);
  for (const entry of groups[2].entries) { assert.equal(entry.date, null); assert.equal(entry.time, ''); }
  assert.equal(groups[0].entries[0].item, items[0]);
  assert.equal(groups[0].entries[1].item, items[2]);
  assert.equal(groups[0].entries[0].date.toISOString(), '2024-03-10T07:15:00.000Z');
  const flat = [...groupTimelineEvents(items, options).values()];
  assert.equal(flat.length, 1);
  assert.equal(flat[0].label, '');
  assert.deepEqual(flat[0].entries.map(entry => entry.item), [...items]);
  assert.ok(flat[0].entries[0].time.includes(' · '));
  assert.ok(!groups[0].entries[0].time.includes(' · '));
  assert.equal(parseTimelineDate(undefined), null);
  assert.equal(parseTimelineDate('invalid'), null);
  assert.equal(parseTimelineDate(0).toISOString(), '1970-01-01T00:00:00.000Z');
});
