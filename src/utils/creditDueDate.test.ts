import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  applyDebtTransaction,
  computeCreditDueDate,
  evaluateDebtDueStatus,
} from './posCalculations';
import { buildDebtDueNotifications } from './expiryNotifications';
import type { DebtCustomer, User } from '../types/pos';

const mockUser: User = {
  id: 'usr-1',
  businessId: 'biz-1',
  username: 'cashier1',
  email: 'cashier@example.com',
  fullName: 'Ada Cashier',
  role: 'cashier',
  roleLabel: 'Cashier',
  assignedShopIds: ['shop-1'],
  permissions: [],
  status: 'active',
  createdAt: '2026-01-01',
  lastLoginAt: '2026-12-25',
};

const baseCustomer: DebtCustomer = {
  id: 'cust-1',
  shopId: 'shop-1',
  businessId: 'biz-1',
  fullName: 'Chidi Obi',
  phone: '08012345678',
  creditLimitEnabled: false,
  creditLimitAmount: 0,
  totalCredit: 0,
  amountPaid: 0,
  balanceRemaining: 0,
  createdAt: '2026-12-01',
  updatedAt: '2026-12-01',
};

describe('Credit Facility Due Date & Follow-up Status', () => {
  it('computes 7, 14, and 30 day due dates accurately across month/year boundaries', () => {
    assert.equal(computeCreditDueDate('2026-12-25', 7), '2027-01-01');
    assert.equal(computeCreditDueDate('2026-12-25', 14), '2027-01-08');
    assert.equal(computeCreditDueDate('2026-12-25', 30), '2027-01-24');
  });

  it('stores dueDate on credit transactions, tracks earliest unpaid nextDueDate, and clears when settled', () => {
    const first = applyDebtTransaction(baseCustomer, 'credit', 15000, {
      dueDate: '2027-01-01',
      user: mockUser,
      timestampIso: '2026-12-25 09:30 AM',
    });
    assert.equal(first.transaction.dueDate, '2027-01-01');
    assert.equal(first.updatedCustomer.nextDueDate, '2027-01-01');

    // A later credit with a further due date preserves the earlier due date
    const second = applyDebtTransaction(first.updatedCustomer, 'credit', 5000, {
      dueDate: '2027-01-15',
      user: mockUser,
      timestampIso: '2026-12-26 10:00 AM',
    });
    assert.equal(second.updatedCustomer.nextDueDate, '2027-01-01');

    // Full settlement clears nextDueDate
    const settled = applyDebtTransaction(second.updatedCustomer, 'deposit', 20000, {
      paymentMethod: 'cash',
      user: mockUser,
      timestampIso: '2026-12-28 02:00 PM',
    });
    assert.equal(settled.updatedCustomer.balanceRemaining, 0);
    assert.equal(settled.updatedCustomer.nextDueDate, undefined);
  });

  it('evaluates upcoming, due_today, overdue, none, and settled statuses cleanly', () => {
    assert.equal(
      evaluateDebtDueStatus('2027-01-01', 10000, '2026-12-25').status,
      'upcoming'
    );
    assert.equal(
      evaluateDebtDueStatus('2026-12-25', 10000, '2026-12-25').status,
      'due_today'
    );
    const overdue = evaluateDebtDueStatus('2026-12-20', 10000, '2026-12-25');
    assert.equal(overdue.status, 'overdue');
    assert.equal(overdue.daysDiff, 5);
    assert.equal(overdue.label, 'Overdue by 5 days');
    assert.equal(evaluateDebtDueStatus(undefined, 10000, '2026-12-25').status, 'none');
    assert.equal(evaluateDebtDueStatus('2026-12-20', 0, '2026-12-25').status, 'settled');
  });

  it('builds Debt Due bell notifications within 3 days, due today, and overdue, ignoring >3 days or settled', () => {
    const customers: DebtCustomer[] = [
      { ...baseCustomer, id: 'c-overdue', fullName: 'Overdue Customer', balanceRemaining: 5000, nextDueDate: '2026-12-22' },
      { ...baseCustomer, id: 'c-today', fullName: 'Due Today Customer', balanceRemaining: 8000, nextDueDate: '2026-12-25' },
      { ...baseCustomer, id: 'c-3days', fullName: '3 Days Customer', balanceRemaining: 12000, nextDueDate: '2026-12-28' },
      { ...baseCustomer, id: 'c-5days', fullName: '5 Days Customer', balanceRemaining: 9000, nextDueDate: '2026-12-30' },
      { ...baseCustomer, id: 'c-settled', fullName: 'Settled Customer', balanceRemaining: 0, nextDueDate: '2026-12-24' },
    ];
    const alerts = buildDebtDueNotifications(customers, '2026-12-25');
    assert.equal(alerts.length, 3);
    assert.equal(alerts[0].customerId, 'c-overdue');
    assert.equal(alerts[0].milestone, 'overdue');
    assert.equal(alerts[1].customerId, 'c-today');
    assert.equal(alerts[1].milestone, 'due_today');
    assert.equal(alerts[2].customerId, 'c-3days');
    assert.equal(alerts[2].milestone, 'due_in_3_days');
  });
});
