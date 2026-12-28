import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { filterAndSortSalesHistory } from './posCalculations';
import type { SaleTransaction } from '../types/pos';

function makeSale(
  overrides: Partial<SaleTransaction> & Pick<SaleTransaction, 'id' | 'receiptNumber' | 'status'>
): SaleTransaction {
  return {
    shopId: 'shop-1',
    businessId: 'biz-1',
    terminalId: 'POS-1',
    cashierUserId: 'u-1',
    cashierName: 'Pinky Amaka',
    items: [
      {
        id: 'line-1',
        productId: 'prod-1',
        productName: 'Amala',
        sku: 'AML-001',
        barcode: '100001',
        unit: 'Plate',
        costPrice: 300,
        unitPrice: 500,
        quantity: 1,
        lineTotal: 500,
      },
    ],
    subtotal: 500,
    discountAmount: 0,
    taxRatePercent: 0,
    taxAmount: 0,
    totalAmount: 500,
    paymentMethod: 'cash',
    amountTendered: 500,
    changeDue: 0,
    syncStatus: 'synced',
    createdAt: '2026-12-28 10:00:00',
    ...overrides,
  };
}

describe('filterAndSortSalesHistory status matching', () => {
  const sampleSales: SaleTransaction[] = [
    makeSale({
      id: 's-live',
      receiptNumber: 'PFF-2026-0101',
      status: 'completed',
      createdAt: '2026-12-28 11:00:00',
      items: [
        {
          id: 'l-1',
          productId: 'p-1',
          productName: 'Amala',
          sku: 'AML-001',
          barcode: '100001',
          unit: 'Plate',
          costPrice: 300,
          unitPrice: 500,
          quantity: 1,
          lineTotal: 500,
        },
        {
          id: 'l-2',
          productId: 'p-2',
          productName: 'Turkey Big',
          sku: 'TB-1007',
          barcode: '100002',
          unit: 'pcs',
          costPrice: 5000,
          unitPrice: 7000,
          quantity: 1,
          lineTotal: 7000,
        },
      ],
      subtotal: 7500,
      totalAmount: 7500,
      amountTendered: 7500,
    }),
    makeSale({
      id: 's-demo',
      receiptNumber: 'PFF-2026-0100',
      status: 'completed_demo',
      createdAt: '2026-12-28 10:30:00',
    }),
    makeSale({
      id: 's-pending',
      receiptNumber: 'PFF-2026-0099',
      status: 'pending_sync',
      syncStatus: 'pending_local_queue',
      createdAt: '2026-12-28 09:00:00',
    }),
  ];

  it("returns both 'completed' and 'completed_demo' when statusFilter is 'completed_demo'", () => {
    const result = filterAndSortSalesHistory(sampleSales, {
      statusFilter: 'completed_demo',
    });
    assert.deepEqual(
      result.map((s) => s.id),
      ['s-live', 's-demo']
    );
  });

  it("returns both 'completed' and 'completed_demo' when statusFilter is 'completed'", () => {
    const result = filterAndSortSalesHistory(sampleSales, {
      statusFilter: 'completed',
    });
    assert.deepEqual(
      result.map((s) => s.id),
      ['s-live', 's-demo']
    );
  });

  it("returns only pending_sync sales when statusFilter is 'pending_sync'", () => {
    const result = filterAndSortSalesHistory(sampleSales, {
      statusFilter: 'pending_sync',
    });
    assert.deepEqual(
      result.map((s) => s.id),
      ['s-pending']
    );
  });

  it('finds multi-item receipt when searching by any item name', () => {
    const result = filterAndSortSalesHistory(sampleSales, {
      searchQuery: 'turkey big',
      statusFilter: 'completed_demo',
    });
    assert.deepEqual(
      result.map((s) => s.id),
      ['s-live']
    );
  });
});
