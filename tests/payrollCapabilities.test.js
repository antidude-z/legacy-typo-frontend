import test from 'node:test';
import assert from 'node:assert/strict';
import { canEditPayroll, canChangePayrollStatus } from '../src/accounting/payrollCapabilities.js';

test('payroll editing fails closed and follows server capability and paid state', () => {
  assert.equal(canEditPayroll(undefined), false);
  assert.equal(canEditPayroll({ item: { status: 'calc' } }), false);
  assert.equal(canEditPayroll({ can_edit: false, item: { status: 'calc' } }), false);
  assert.equal(canEditPayroll({ can_edit: true, item: { status: 'paid' } }), false);
  assert.equal(canEditPayroll({ can_edit: true, item: { status: 'calc' } }), true);
  assert.equal(canEditPayroll({ can_edit: true }), true);
});

test('paid status can be explicitly reopened by editors, never by readers', () => {
  assert.equal(canChangePayrollStatus(undefined), false);
  assert.equal(canChangePayrollStatus({ can_edit: false, item: { status: 'paid' } }), false);
  assert.equal(canChangePayrollStatus({ can_edit: true, item: { status: 'paid' } }), true);
});