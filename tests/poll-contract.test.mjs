import test from 'node:test';
import assert from 'node:assert/strict';
import { assertPollOptions, calculatePollResults, canVoteInPoll, DEFAULT_POLL_LABELS } from '../dist/index.js';

// Exhaustively enumerate floor/ceiling allocations for small integer votes.
// Minimize exact total absolute error; prefer earlier options on equal error.
// This oracle does not rank or sort remainders like the production algorithm.
function referencePercentages(counts) {
  const total = counts.reduce((sum, count) => sum + count, 0);
  if (!total) return counts.map(() => 0);
  const floors = counts.map(count => Math.floor(count * 100 / total));
  const ceilings = counts.map(count => Math.ceil(count * 100 / total));
  let best, error = Infinity;
  for (let mask = 0; mask < 2 ** counts.length; mask++) {
    const candidate = counts.map((_, index) => mask & (1 << index) ? ceilings[index] : floors[index]);
    if (candidate.reduce((sum, value) => sum + value, 0) !== 100) continue;
    const cost = candidate.reduce((sum, value, index) => sum + Math.abs(value * total - 100 * counts[index]), 0);
    const firstDifference = best && candidate.findIndex((value, index) => value !== best[index]);
    if (!best || cost < error || (cost === error && firstDifference >= 0 && candidate[firstDifference] > best[firstDifference])) {
      best = candidate;
      error = cost;
    }
  }
  assert.ok(best, 'reference allocation must exist');
  return best;
}

const optionsFor = counts => Object.freeze(counts.map((votes, index) => Object.freeze({ id: String(index), label: 'Option ' + index, votes, disabled: index === 1 })));

test('poll matches independent optimal allocations for every four-option distribution of zero to four votes', () => {
  for (let encoded = 0; encoded < 5 ** 4; encoded++) {
    const counts = Array.from({ length: 4 }, (_, index) => Math.floor(encoded / 5 ** index) % 5);
    const options = optionsFor(counts), result = calculatePollResults(options, '2');
    const total = counts.reduce((sum, count) => sum + count, 0);
    assert.deepEqual(result.rows.map(row => row.percentage), referencePercentages(counts), JSON.stringify(counts));
    assert.equal(result.totalExact, BigInt(total));
    assert.equal(result.total, total);
    assert.deepEqual(result.rows.map(row => row.selected), [false, false, true, false]);
    for (const [index, row] of result.rows.entries()) {
      assert.equal(row.option, options[index]);
      assert.equal(row.fraction, total ? counts[index] / total : 0);
    }
  }
});

test('large unequal vote totals preserve exact apportionment, fractions and option order', () => {
  const unit = 2 ** 51 - 1;
  const options = optionsFor([unit, 4 * unit, 2 * unit]);
  const result = calculatePollResults(options, '1');
  assert.equal(result.totalExact, BigInt(unit) * 7n);
  assert.equal(result.total, Number(BigInt(unit) * 7n));
  assert.deepEqual(result.rows.map(row => row.percentage), [14, 57, 29]);
  assert.deepEqual(result.rows.map(row => row.selected), [false, true, false]);
  for (const [index, fraction] of [1 / 7, 4 / 7, 2 / 7].entries()) {
    assert.ok(Math.abs(result.rows[index].fraction - fraction) < 1e-15);
    assert.equal(result.rows[index].option, options[index]);
  }
});

test('invalid votes do not count, but disabled options retain historical votes', () => {
  const options = optionsFor([undefined, 3, 1, Number.MAX_SAFE_INTEGER + 1, -Infinity, -0, '10', null]);
  const result = calculatePollResults(options);
  assert.equal(result.totalExact, 4n);
  assert.equal(result.total, 4);
  assert.deepEqual(result.rows.map(row => row.percentage), [0, 75, 25, 0, 0, 0, 0, 0]);
  assert.deepEqual(result.rows.map(row => row.fraction), [0, 0.75, 0.25, 0, 0, 0, 0, 0]);
  assert.ok(result.rows.every(row => row.selected === false));
  assert.deepEqual(calculatePollResults([]), { rows: [], total: 0, totalExact: 0n });
});

test('poll validates string identity without rejecting an empty string ID or coercing selected IDs', () => {
  const options = Object.freeze([Object.freeze({ id: '', label: 'Empty key', votes: 1 }), Object.freeze({ id: '0', label: 'Zero key', votes: 1 })]);
  assert.doesNotThrow(() => assertPollOptions(options));
  for (const invalid of [[null], [undefined], [{ id: 0 }], [{ label: 'No key' }], [{ id: '' }, { id: '' }]]) {
    assert.throws(() => assertPollOptions(invalid), TypeError);
    assert.throws(() => calculatePollResults(invalid), TypeError);
  }
  assert.deepEqual(calculatePollResults(options, '').rows.map(row => row.selected), [true, false]);
  assert.deepEqual(calculatePollResults(options, 'unknown').rows.map(row => row.selected), [false, false]);
  assert.equal(canVoteInPoll({}, null, options[0]), true);
  assert.equal(canVoteInPoll({}, '', options[1]), false);
  assert.equal(canVoteInPoll({ disabled: false, pending: false, showResults: false }, null, options[1]), true);
  assert.ok(Object.isFrozen(DEFAULT_POLL_LABELS));
});
