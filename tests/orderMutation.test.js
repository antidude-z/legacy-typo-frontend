import test from 'node:test';
import assert from 'node:assert/strict';
import { orderMutation } from '../src/orders/orderMutation.js';

test('mutations accept confirmed success and surface HTTP/network failures', async () => {
  await orderMutation('/test', {}, 'Save', async () => ({ ok: true }));
  for (const status of [422, 403, 500]) {
    await assert.rejects(orderMutation('/test', {}, 'Save', async () => ({
      ok: false, status, json: async () => ({ detail: 'Rejected' }),
    })), /Save: Rejected/);
  }
  await assert.rejects(orderMutation('/test', {}, 'Save', async () => { throw new Error('offline'); }), /соединения/);
  await assert.rejects(orderMutation('/test', {}, 'Save', async () => ({
    ok: false, status: 500, json: async () => { throw new Error('HTML'); },
  })), /HTTP 500/);
  await assert.rejects(orderMutation('/test', {}, 'Save', async () => ({
    ok: false, status: 422, json: async () => ({ detail: [{ loc: ['body', 'title'], msg: 'required' }] }),
  })), /body.title: required/);
  await assert.rejects(orderMutation('/test', {}, 'Save', async () => ({
    ok: false, status: 422, json: async () => ({ error: 'missing_blank_price' }),
  })), /Цена бумаги\/материала не найдена/);
});