import test from 'node:test';
import assert from 'node:assert/strict';
import { calculatePollResults } from '../dist/index.js';

test('poll does not coerce a numeric external selection into a string option identity', () => {
  const options = Object.freeze([{ id: '0', label: 'Zero', votes: 1 }, { id: '', label: 'Empty', votes: 1 }]);
  for (const selected of [0, false]) {
    const result = calculatePollResults(options, selected);
    assert.deepEqual(result.rows.map(row => row.selected), [false, false]);
    assert.deepEqual(result.rows.map(row => row.percentage), [50, 50]);
  }
});
