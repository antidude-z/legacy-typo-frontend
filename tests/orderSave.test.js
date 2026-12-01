import test from 'node:test';
import assert from 'node:assert/strict';
import { saveOrderSequence } from '../src/orders/orderSave.js';

test('save-and-calculate awaits current form save before recalculating', async () => {
  const calls = [];
  const payload = { printing: 200, markups: [{ type: 'paper', value: 25, active: true }] };
  const result = await saveOrderSequence(10, payload, true, async (url, options) => {
    calls.push([url, options]);
    return new Response(JSON.stringify(options.method === 'PUT' ? { calculation: {} } : { result: '1750' }));
  });
  assert.deepEqual(JSON.parse(calls[0][1].body), payload);
  assert.equal(calls[1][0], '/api/orders/10/recalculate');
  assert.equal(result.calculation.result, '1750');
});

test('failed save never triggers calculation; failed calculation is not reported as success', async () => {
  let calls = 0;
  await assert.rejects(saveOrderSequence(10, {}, true, async () => {
    calls++; return new Response('{}', { status: 422 });
  }), /Не удалось сохранить/);
  assert.equal(calls, 1);
  await assert.rejects(saveOrderSequence(10, {}, true, async () => {
    calls++; return new Response('{}', { status: calls === 2 ? 200 : 500 });
  }), /Заказ сохранен, но расчет не выполнен/);
});

test('explicit save-only never recalculates', async () => {
  let calls = 0;
  const result = await saveOrderSequence(10, {}, false, async () => {
    calls++; return new Response('{}');
  });
  assert.equal(calls, 1);
  assert.equal(result.calculation, null);
});