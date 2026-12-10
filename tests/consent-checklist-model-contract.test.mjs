import test from 'node:test';
import assert from 'node:assert/strict';
import {
  sameConsentCategories, sameConsentSelection, normalizeConsentSelection,
  parseConsentSelection, serializeConsentSelection, checklistProgress,
  toggleChecklistItem, toggleTimelineKey,
} from '../dist/index.js';

const policy = Object.freeze([
  Object.freeze({ id: 'essential', label: 'Essential', required: true }),
  Object.freeze({ id: 'analytics', label: 'Analytics', description: 'Audience metrics' }),
  Object.freeze({ id: 'preferences', label: 'Preferences' }),
]);

test('consent policy equality distinguishes changed identities, descriptions and ordering', () => {
  const copies = policy.map(category => ({ ...category, required: !!category.required, description: category.description ?? '' }));
  assert.equal(sameConsentCategories(policy, copies), true);
  assert.equal(sameConsentCategories(copies, policy), true);
  assert.equal(sameConsentCategories(policy, [...policy].reverse()), false);
  assert.equal(sameConsentCategories(policy, policy.slice(0, 2)), false);
  assert.equal(sameConsentCategories(policy.slice(0, 2), policy), false);
  assert.equal(sameConsentCategories(policy, [policy[0], { ...policy[1], id: 'metrics' }, policy[2]]), false);
  assert.equal(sameConsentCategories(policy, [policy[0], { ...policy[1], description: 'Changed purpose' }, policy[2]]), false);
});

test('no consent decision differs from an empty decision and selection equality preserves order', () => {
  assert.equal(sameConsentSelection(null, null), true);
  assert.equal(sameConsentSelection([], null), false);
  assert.equal(sameConsentSelection(null, []), false);
  assert.equal(sameConsentSelection([], []), true);
  assert.equal(sameConsentSelection(['analytics', 'preferences'], ['preferences', 'analytics']), false);
  assert.equal(sameConsentSelection(['analytics'], ['analytics', 'preferences']), false);
  assert.equal(sameConsentSelection(['analytics', 'preferences'], ['analytics']), false);
  assert.equal(sameConsentSelection(['analytics'], ['preferences']), false);
});

test('normalization returns unique policy-ordered selections without mutating caller data', () => {
  const requested = Object.freeze(['preferences', 'obsolete', 'analytics', 'preferences']);
  assert.deepEqual(normalizeConsentSelection(policy, requested), ['essential', 'analytics', 'preferences']);
  assert.deepEqual(normalizeConsentSelection(policy, []), ['essential']);
  assert.deepEqual(normalizeConsentSelection([], requested), []);
  assert.deepEqual(requested, ['preferences', 'obsolete', 'analytics', 'preferences']);
});

test('stored decisions use exact policy versions and reject malformed decisions atomically', () => {
  const saved = serializeConsentSelection('2', Object.freeze(['preferences', 'analytics', 'preferences']));
  assert.deepEqual(JSON.parse(saved), { version: '2', value: ['preferences', 'analytics'] });
  assert.deepEqual(parseConsentSelection(saved, '2', policy), ['essential', 'analytics', 'preferences']);
  assert.equal(parseConsentSelection(saved, 2, policy), null);
  assert.equal(parseConsentSelection(null, '2', policy), null);
  assert.equal(parseConsentSelection('null', '2', policy), null);
  assert.equal(parseConsentSelection('{"version":"2","value":"analytics"}', '2', policy), null);
  assert.equal(parseConsentSelection('{"version":"2","value":["analytics",null]}', '2', policy), null);
  assert.deepEqual(parseConsentSelection('{"version":"2","value":[]}', '2', policy), ['essential']);
});

test('checklist counts required completion and retains only the next unfinished expandable task', () => {
  const items = Object.freeze([
    Object.freeze({ id: 'plain', title: 'Plain task' }),
    Object.freeze({ id: 'done', title: 'Done', done: true, description: 'Finished' }),
    Object.freeze({ id: 'optional', title: 'Optional', optional: true, secondaryAction: { label: 'Learn' } }),
    Object.freeze({ id: 'action', title: 'Action', action: { label: 'Configure' } }),
  ]);
  const selected = Object.freeze(['external', 'done', 'external']);
  const first = checklistProgress(items, selected);
  assert.deepEqual(first.completeIds, new Set(['external', 'done']));
  assert.equal(first.count, 1);
  assert.equal(first.total, 3);
  assert.equal(first.firstIncomplete, 'optional');
  assert.equal(first.complete, false);
  const second = checklistProgress(items, ['optional', 'plain']);
  assert.equal(second.firstIncomplete, 'action');
  assert.equal(second.count, 2);
  const last = checklistProgress(items, ['plain', 'action']);
  assert.equal(last.complete, true);
  assert.equal(last.firstIncomplete, 'optional');
  assert.equal(checklistProgress(items, ['plain', 'action', 'optional']).firstIncomplete, undefined);
  assert.deepEqual(selected, ['external', 'done', 'external']);
});

test('a checklist without required tasks is complete without marking optional tasks done', () => {
  assert.deepEqual(checklistProgress([], []), {
    completeIds: new Set(), count: 0, total: 0, firstIncomplete: undefined, complete: true,
  });
  const result = checklistProgress([{ id: 'optional', title: 'Optional', optional: true, description: 'Details' }], []);
  assert.deepEqual(result, {
    completeIds: new Set(), count: 0, total: 0, firstIncomplete: 'optional', complete: true,
  });
});

test('checklist and timeline toggles preserve other keys and never mutate the supplied collection', () => {
  const original = Object.freeze(['a', 'b', 'a']);
  assert.deepEqual(toggleChecklistItem(original, 'a', true), ['a', 'b']);
  assert.deepEqual(toggleChecklistItem(original, 'c', true), ['a', 'b', 'c']);
  assert.deepEqual(toggleChecklistItem(original, 'a', false), ['b']);
  assert.deepEqual(toggleChecklistItem(original, 'c', false), ['a', 'b']);
  assert.deepEqual(toggleTimelineKey(original, 'b'), ['a']);
  assert.deepEqual(toggleTimelineKey(original, 'c'), ['a', 'b', 'c']);
  assert.deepEqual(original, ['a', 'b', 'a']);
});
