import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const detail = readFileSync(new URL('../src/orders/OrderDetail.svelte', import.meta.url), 'utf8');
const mutation = readFileSync(new URL('../src/orders/orderMutation.js', import.meta.url), 'utf8');
const form = readFileSync(new URL('../src/orders/OrderForm.svelte', import.meta.url), 'utf8');

test('order forms expose negotiated sale total, volume and wide dimensions', () => {
  for (const id of ['detail_total', 'detail_volume', 'detail_width', 'detail_height']) {
    assert.match(detail, new RegExp(`id="${id}"`));
  }
  for (const id of ['order_total', 'order_volume', 'order_width', 'order_height']) {
    assert.match(form, new RegExp(`id="${id}"`));
  }
  assert.match(detail, /total: form\.total/);
  assert.match(form, /order_total: total/);
  assert.match(form, /order_width: width/);
  assert.match(form, /order_height: height/);
});

test('blank editor exposes production inputs and fixed-plate behavior', () => {
  for (const field of ['colors_front', 'colors_back', 'details_per_sheet', 'pages_per_sheet', 'comments', 'fix_plates', 'plates']) {
    assert.match(detail, new RegExp(`blankForm\\.${field}`));
  }
  assert.match(detail, /automaticPlates/);
  assert.match(detail, /chooseImposition/);
  assert.match(detail, /readonly=\{!blankForm\.fix_plates\}/);
});

test('blank price override is explicit and omitted for ordinary saves', () => {
  assert.match(detail, /id="blank_paper_price"/);
  assert.match(detail, /if \(!overrideBlankPrice\) delete payload\.paper_price/);
  assert.match(mutation, /missing_blank_price/);
  assert.match(detail, /function selectMaterial/);
  assert.match(detail, /material_id: '', paper_price: undefined/);
  assert.match(detail, /paper_id: '', paper_price: undefined/);
});

test('afterprint editor populates defaults and preserves explicit ordering and malformed data', () => {
  assert.match(detail, /const parameter_order =/);
  assert.match(detail, /parameter_order\.push\(String\(parameter\.id\)\)/);
  assert.match(detail, /parameter\.values\[0\]\?\.id/);
  assert.match(detail, /if \(!entry\.parameters_error\) return entry/);
  assert.match(detail, /return \{ id: entry\.id, active: entry\.active \}/);
  assert.match(detail, /Исторические параметры не удалось прочитать/);
});