import test from 'node:test';
import assert from 'node:assert/strict';
import { mergeOperationMarkup } from '../src/orders/orderMarkups.js';

test('operation activation preserves unsaved percentages and unrelated flags', () => {
  const original = [{ type: 'design', active: false, value: '25' }, { type: 'paper', active: false, value: '35' }];
  const merged = mergeOperationMarkup(original, { type: 'design', active: true, value: '10' });
  assert.deepEqual(merged, [{ type: 'design', active: true, value: '25' }, original[1]]);
  assert.equal(original[0].active, false);
});

test('missing markup receives server default and no activation leaves state untouched', () => {
  const original = [];
  assert.equal(mergeOperationMarkup(original, null), original);
  assert.deepEqual(mergeOperationMarkup(original, { type: 'compile', active: true, value: '10' }),
    [{ type: 'compile', active: true, value: '10' }]);
});