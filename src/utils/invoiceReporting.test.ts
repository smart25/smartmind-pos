import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  commercialInvoiceToSaleTransaction,
  convertCommercialInvoicesToSaleTransactions,
  isReportableCommercialInvoice,
} from './invoiceReporting';
import {
  buildSalesSummaryReportData,
  filterAndSortSalesHistory,
  getSaleAmountForPaymentFilter,
} from './posCalculations';
import { buildEndOfDayReportData } from './endOfDayReport';
import type { DebtTransaction, Invoice, SaleTransaction } from '../types/pos';

function makeInvoice(
  overrides: Partial<Invoice> & Pick<Invoice, 'id' | 'invoiceNumber'>
): Invoice {
  return {
    shopId: 'shop-1',
    businessId: 'biz-1',
    documentType: 'commercial',
    issueDate: '2026-12-28',
    dueDate: '2027-01-04',
    customerId: 'cust-1',
    customerName: 'Adaeze Obi',
    customerPhone: '08011112222',
    items: [
      {
        id: 'li-1',
        productId: 'prod-1',
        sku: 'BRK-01',
        barcode: '1001',
        productName: 'Red Bricks',
        unit: 'Pack',
        unitPrice: 8500,
        quantity: 2,
        lineTotal: 17000,
      },
    ],
    subtotal: 17000,
    discountAmount: 0,
    taxRatePercent: 0,
    taxAmount: 0,
    totalAmount: 17000,
    amountPaid: 0,
    balanceRemaining: 17000,
    payments: [],
    status: 'unpaid',
    createdByUserId: 'u-1',
    createdByName: 'Pinky Amaka',
    createdAt: '2026-12-28 10:00:00',
    updatedAt: '2026-12-28 10:00:00',
    ...overrides,
  };
}

describe('Invoice Reporting & Unified Accounting', () => {
  it('excludes proforma quotes, drafts, and cancelled invoices while including active commercial invoices', () => {
    const invoices: Invoice[] = [
      makeInvoice({ id: '1', invoiceNumber: 'INV-001', status: 'paid' }),
      makeInvoice({ id: '2', invoiceNumber: 'INV-002', status: 'partially_paid' }),
      makeInvoice({ id: '3', invoiceNumber: 'INV-003', status: 'unpaid' }),
      makeInvoice({ id: '4', invoiceNumber: 'INV-004', status: 'overdue' }),
      makeInvoice({
        id: '5',
        invoiceNumber: 'PRO-001',
        documentType: 'proforma',
        status: 'unpaid',
      }),
      makeInvoice({
        id: '6',
        invoiceNumber: 'PRO-002',
        documentType: undefined,
        status: 'unpaid',
      }),
      makeInvoice({ id: '7', invoiceNumber: 'INV-005', status: 'draft' }),
      makeInvoice({ id: '8', invoiceNumber: 'INV-006', status: 'cancelled' }),
    ];

    assert.equal(isReportableCommercialInvoice(invoices[0]), true);
    assert.equal(isReportableCommercialInvoice(invoices[1]), true);
    assert.equal(isReportableCommercialInvoice(invoices[2]), true);
    assert.equal(isReportableCommercialInvoice(invoices[3]), true);
    assert.equal(isReportableCommercialInvoice(invoices[4]), false);
    assert.equal(isReportableCommercialInvoice(invoices[5]), false);
    assert.equal(isReportableCommercialInvoice(invoices[6]), false);
    assert.equal(isReportableCommercialInvoice(invoices[7]), false);

    const adapted = convertCommercialInvoicesToSaleTransactions(invoices, 'PFF-01');
    assert.deepEqual(
      adapted.map((s) => s.receiptNumber),
      ['INV-001', 'INV-002', 'INV-003', 'INV-004']
    );
  });

  it('maps unpaid, single-tender paid, and multi-tender paid commercial invoices accurately', () => {
    const unpaid = commercialInvoiceToSaleTransaction(
      makeInvoice({ id: 'u', invoiceNumber: 'INV-U', amountPaid: 0, balanceRemaining: 17000, status: 'unpaid' }),
      'PFF-01'
    );
    assert.equal(unpaid.paymentMethod, 'credit');
    assert.equal(unpaid.invoiceBalanceRemaining, 17000);
    assert.equal(unpaid.sourceType, 'invoice');

    const singlePaid = commercialInvoiceToSaleTransaction(
      makeInvoice({
        id: 'sp',
        invoiceNumber: 'INV-SP',
        amountPaid: 17000,
        balanceRemaining: 0,
        status: 'paid',
        payments: [
          {
            id: 'pmt-1',
            invoiceId: 'sp',
            amount: 17000,
            paymentMethod: 'bank_transfer',
            recordedByUserId: 'u-1',
            recordedByName: 'Pinky Amaka',
            recordedAt: '2026-12-28 11:00:00',
          },
        ],
      }),
      'PFF-01'
    );
    assert.equal(singlePaid.paymentMethod, 'bank_transfer');
    assert.equal(singlePaid.invoiceBalanceRemaining, 0);

    const multiPaid = commercialInvoiceToSaleTransaction(
      makeInvoice({
        id: 'mp',
        invoiceNumber: 'INV-MP',
        amountPaid: 17000,
        balanceRemaining: 0,
        status: 'paid',
        payments: [
          {
            id: 'pmt-a',
            invoiceId: 'mp',
            amount: 10000,
            paymentMethod: 'cash',
            recordedByUserId: 'u-1',
            recordedByName: 'Pinky Amaka',
            recordedAt: '2026-12-28 11:00:00',
          },
          {
            id: 'pmt-b',
            invoiceId: 'mp',
            amount: 7000,
            paymentMethod: 'pos_card',
            recordedByUserId: 'u-1',
            recordedByName: 'Pinky Amaka',
            recordedAt: '2026-12-28 12:00:00',
          },
        ],
      }),
      'PFF-01'
    );
    assert.equal(multiPaid.paymentMethod, 'split_payment');
    assert.deepEqual(multiPaid.paymentSplits, [
      { method: 'cash', amount: 10000 },
      { method: 'pos_card', amount: 7000 },
    ]);
  });

  it('allocates partially paid invoice accurately across transfer, credit, and payment filters without double-counting', () => {
    const partial = commercialInvoiceToSaleTransaction(
      makeInvoice({
        id: 'p1',
        invoiceNumber: 'INV-PART',
        totalAmount: 17000,
        amountPaid: 7000,
        balanceRemaining: 10000,
        status: 'partially_paid',
        payments: [
          {
            id: 'pmt-7k',
            invoiceId: 'p1',
            amount: 7000,
            paymentMethod: 'bank_transfer',
            recordedByUserId: 'u-1',
            recordedByName: 'Pinky Amaka',
            recordedAt: '2026-12-28 11:30:00',
          },
        ],
      }),
      'PFF-01'
    );

    const summary = buildSalesSummaryReportData([partial]);
    assert.equal(summary.totalSales, 17000);
    assert.equal(summary.transferTotal, 7000);
    assert.equal(summary.creditSalesTotal, 10000);
    assert.equal(summary.outstandingCredit, 10000);

    const byCredit = filterAndSortSalesHistory([partial], {
      paymentFilter: 'credit',
    });
    const byTransfer = filterAndSortSalesHistory([partial], {
      paymentFilter: 'bank_transfer',
    });
    const byCustomer = filterAndSortSalesHistory([partial], {
      searchQuery: 'adaeze',
    });
    assert.equal(byCredit.length, 1);
    assert.equal(byTransfer.length, 1);
    assert.equal(byCustomer.length, 1);
    assert.equal(getSaleAmountForPaymentFilter(partial, 'credit'), 10000);
    assert.equal(getSaleAmountForPaymentFilter(partial, 'bank_transfer'), 7000);
    assert.equal(getSaleAmountForPaymentFilter(partial, 'cash'), 0);
  });

  it('deduplicates invoice payments from Debt Book deposits in End of Day while capturing walk-in invoices', () => {
    const invoices: Invoice[] = [
      makeInvoice({
        id: 'inv-linked',
        invoiceNumber: 'INV-LTV-001',
        totalAmount: 17000,
        amountPaid: 7000,
        balanceRemaining: 10000,
        status: 'partially_paid',
        payments: [
          {
            id: 'pmt-100',
            invoiceId: 'inv-linked',
            amount: 7000,
            paymentMethod: 'bank_transfer',
            recordedByUserId: 'u-1',
            recordedByName: 'Pinky Amaka',
            recordedAt: '2026-12-28 12:00:00',
          },
        ],
      }),
      makeInvoice({
        id: 'inv-walkin',
        invoiceNumber: 'INV-LTV-002',
        customerId: undefined,
        customerName: 'Walk-in Buyer',
        customerPhone: '',
        totalAmount: 5000,
        amountPaid: 5000,
        balanceRemaining: 0,
        status: 'paid',
        payments: [
          {
            id: 'pmt-200',
            invoiceId: 'inv-walkin',
            amount: 5000,
            paymentMethod: 'cash',
            recordedByUserId: 'u-1',
            recordedByName: 'Pinky Amaka',
            recordedAt: '2026-12-28 13:00:00',
          },
        ],
      }),
    ];

    const debtTransactions: DebtTransaction[] = [
      {
        id: 'dt-dup-inv',
        shopId: 'shop-1',
        businessId: 'biz-1',
        customerId: 'cust-1',
        customerName: 'Adaeze Obi',
        customerPhone: '08011112222',
        type: 'deposit',
        amount: 7000,
        paymentMethod: 'bank_transfer',
        reference: 'INV-LTV-001-PMT-pmt-100',
        notes: 'Payment for invoice INV-LTV-001',
        recordedByUserId: 'u-1',
        recordedByName: 'Pinky Amaka',
        createdAt: '2026-12-28 12:00:00',
      },
      {
        id: 'dt-real-debt',
        shopId: 'shop-1',
        businessId: 'biz-1',
        customerId: 'cust-2',
        customerName: 'Chinedu Eze',
        customerPhone: '08033334444',
        type: 'deposit',
        amount: 3000,
        paymentMethod: 'cash',
        reference: 'DEBT-REPAY-01',
        notes: 'Old balance repayment',
        recordedByUserId: 'u-1',
        recordedByName: 'Pinky Amaka',
        createdAt: '2026-12-28 14:00:00',
      },
    ];

    const sales: SaleTransaction[] = [];
    const eod = buildEndOfDayReportData({
      shopId: 'shop-1',
      businessId: 'biz-1',
      sales,
      invoices,
      debtTransactions,
      transfers: [],
      dateYmd: '2026-12-28',
    });

    assert.equal(eod.invoiceCountIssued, 2);
    assert.equal(eod.invoiceTotalIssued, 22000);
    assert.equal(eod.invoiceTransferPayments, 7000);
    assert.equal(eod.invoiceCashPayments, 5000);
    assert.equal(eod.invoicePaymentsTotal, 12000);
    // Debt Book deposit for INV-LTV-001 must NOT be double-counted
    assert.equal(eod.debtTransferDeposits, 0);
    assert.equal(eod.debtCashDeposits, 3000);
    // Combined expected tenders
    assert.equal(eod.totalExpectedBankTransfer, 7000);
    assert.equal(eod.totalExpectedCash, 8000);
    assert.equal(eod.totalExpectedCollected, 15000);
  });
});
