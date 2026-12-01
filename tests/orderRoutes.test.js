import test from 'node:test';
import assert from 'node:assert/strict';
import { hashTab, orderRoute } from '../src/shared/navigation.js';

test('legacy order child routes map to the current editor tabs', () => {
  assert.deepEqual(orderRoute('/orders/12/edit'), { orderId: '12', tab: 'total' });
  assert.deepEqual(orderRoute('/orders/12', '#blanks'), { orderId: '12', tab: 'blanks' });
  assert.deepEqual(orderRoute('/orders/12/blanks/create'), { orderId: '12', tab: 'blanks' });
  assert.deepEqual(orderRoute('/orders/12/blanks/88/edit'), { orderId: '12', tab: 'blanks', blankId: '88' });
  assert.deepEqual(orderRoute('/orders/12/prepresses/4/edit'), { orderId: '12', tab: 'operations', blankId: null });
  assert.deepEqual(orderRoute('/orders/12/compiles'), { orderId: '12', tab: 'compile' });
  assert.deepEqual(orderRoute('/orders/12/others/7'), { orderId: '12', tab: 'other', blankId: null });
  assert.equal(orderRoute('/orders/12/copy'), null);
  assert.equal(orderRoute('/orders/12/unknown'), null);
  assert.equal(hashTab('#history'), 'history');
  assert.equal(hashTab('#unsupported'), 'total');
});