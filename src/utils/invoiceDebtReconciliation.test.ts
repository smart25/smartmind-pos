import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCanonicalInvoicePaymentReference,
  reconcileShopInvoicesToDebtBook,
} from './invoiceDebtReconciliation';
import { applyDebtTransaction } from './posCalculations';
import type { DebtCustomer, DebtTransaction, Invoice, User } from '../types/pos';

describe('Invoice -> Debt Book Deposit Reconciliation (No Duplicate Deposits)', () => {
  const user = {
    id: 'user-1',
    fullName: 'Asaba Manager',
    role: 'shop_manager',
  } as User;

  const baseCustomer: DebtCustomer = {
    id: 'cust-1',
    shopId: 'shop-asaba',
    businessId: 'biz-lily',
    fullName: 'Bricks Customer',
    phone: '08012345678',
    totalCredit: 0,
    amountPaid: 0,
    balanceRemaining: 0,
    creditLimitEnabled: false,
    creditLimitAmount: 0,
    createdAt: '2026-12-10 10:00:00',
    updatedAt: '2026-12-10 10:00:00',
  };

  it('never duplicates a ₦7,000 deposit on a ₦17,500 invoice when payment has no manual reference', () => {
    const payment = {
      id: 'pmt-1765390001001',
      invoiceId: 'inv-1',
      amount: 7000,
      paymentMethod: 'bank_transfer' as const,
      recordedByUserId: user.id,
      recordedByName: user.fullName,
      recordedAt: '2026-12-10 10:05:00',
    };

    const invoice = {
      id: 'inv-1',
      shopId: 'shop-asaba',
      businessId: 'biz-lily',
      invoiceNumber: 'INV-ASA-20261210-001',
      customerId: 'cust-1',
      customerName: 'Bricks Customer',
      customerPhone: '08012345678',
      totalAmount: 17500,
      amountPaid: 7000,
      balanceRemaining: 10500,
      status: 'partially_paid',
      payments: [payment],
      createdAt: '2026-12-10 10:00:00',
      updatedAt: '2026-12-10 10:05:00',
    } as Invoice;

    // Step 1: Simulate handleSaveInvoice posting the credit + handleRecordInvoicePayment posting the ₦7,000 deposit using canonical ref
    const creditRes = applyDebtTransaction(baseCustomer, 'credit', 17500, {
      reference: invoice.invoiceNumber,
      notes: `Invoice ${invoice.invoiceNumber} issued`,
      user,
      timestampIso: '2026-12-10 10:00:00',
    });

    const canonicalRef = buildCanonicalInvoicePaymentReference(
      invoice.invoiceNumber,
      payment
    );
    assert.equal(canonicalRef, 'INV-ASA-20261210-001-PMT-pmt-1765390001001');

    const depositRes = applyDebtTransaction(creditRes.updatedCustomer, 'deposit', 7000, {
      paymentMethod: 'bank_transfer',
      reference: canonicalRef,
      notes: `Payment for invoice ${invoice.invoiceNumber}`,
      user,
      timestampIso: '2026-12-10 10:05:00',
    });

    const existingTxs: DebtTransaction[] = [
      depositRes.transaction,
      creditRes.transaction,
    ];

    // Step 2: Run reconciliation multiple times — MUST be a no-op (no ₦14,000 duplication!)
    const reconciled = reconcileShopInvoicesToDebtBook({
      shopId: 'shop-asaba',
      businessId: 'biz-lily',
      invoices: [invoice],
      debtCustomers: [depositRes.updatedCustomer],
      debtTransactions: existingTxs,
      currentUser: user,
    });

    assert.equal(reconciled.hadUpdates, false);
    assert.equal(reconciled.newTransactions.length, 0);
    assert.equal(reconciled.updatedCustomers[0].amountPaid, 7000);
    assert.equal(reconciled.updatedCustomers[0].balanceRemaining, 10500);
  });

  it('recognizes legacy mismatched PMT references so older invoices do not duplicate on reload', () => {
    const payment = {
      id: 'pmt-1765390001001',
      invoiceId: 'inv-2',
      amount: 7000,
      paymentMethod: 'cash' as const,
      recordedByUserId: user.id,
      recordedByName: user.fullName,
      recordedAt: '2026-12-10 10:05:00',
    };

    const invoice = {
      id: 'inv-2',
      shopId: 'shop-asaba',
      businessId: 'biz-lily',
      invoiceNumber: 'INV-ASA-20261210-002',
      customerId: 'cust-1',
      customerName: 'Bricks Customer',
      customerPhone: '08012345678',
      totalAmount: 17500,
      amountPaid: 7000,
      balanceRemaining: 10500,
      status: 'partially_paid',
      payments: [payment],
      createdAt: '2026-12-10 10:00:00',
      updatedAt: '2026-12-10 10:05:00',
    } as Invoice;

    const creditRes = applyDebtTransaction(baseCustomer, 'credit', 17500, {
      reference: invoice.invoiceNumber,
      notes: `Invoice ${invoice.invoiceNumber} issued`,
      user,
      timestampIso: '2026-12-10 10:00:00',
    });

    // Legacy mismatched reference produced before fix (different suffix, no "pmt-" prefix)
    const legacyDepositRes = applyDebtTransaction(
      creditRes.updatedCustomer,
      'deposit',
      7000,
      {
        paymentMethod: 'cash',
        reference: 'INV-ASA-20261210-002-PMT-1765390001999',
        notes: `Payment for invoice ${invoice.invoiceNumber}`,
        user,
        timestampIso: '2026-12-10 10:05:00',
      }
    );

    const reconciled = reconcileShopInvoicesToDebtBook({
      shopId: 'shop-asaba',
      businessId: 'biz-lily',
      invoices: [invoice],
      debtCustomers: [legacyDepositRes.updatedCustomer],
      debtTransactions: [legacyDepositRes.transaction, creditRes.transaction],
      currentUser: user,
    });

    assert.equal(reconciled.hadUpdates, false);
    assert.equal(reconciled.newTransactions.length, 0);
    assert.equal(reconciled.updatedCustomers[0].amountPaid, 7000);
  });
});
