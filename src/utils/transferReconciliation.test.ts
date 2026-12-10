import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { reconcileShopTransfersForPeriod } from './transferReconciliation';
import type { ProductTransfer } from '../types/pos';

describe('Product Transfer Reconciliation for Reports & Sales Summary', () => {
  const sampleTransfers: ProductTransfer[] = [
    {
      id: 't1',
      transferNumber: 'TRF-2026-0001',
      businessId: 'biz-1',
      sourceShopId: 'shop-a',
      sourceShopName: 'Shop A',
      destinationShopId: 'shop-b',
      destinationShopName: 'Shop B',
      items: [
        {
          productId: 'p1',
          productName: 'Cement Bag',
          sku: 'CEM-01',
          quantity: 10,
          unit: 'bags',
          costPrice: 5000,
          sellingPrice: 6500,
        },
      ],
      totalItems: 1,
      totalQuantity: 10,
      status: 'pending', // Already deducted from Shop A!
      initiatedByUserId: 'user-a',
      initiatedByUserName: 'User A',
      initiatedAt: '2026-12-10T09:00:00',
      createdAt: '2026-12-10T09:00:00',
      updatedAt: '2026-12-10T09:00:00',
    },
    {
      id: 't2',
      transferNumber: 'TRF-2026-0002',
      businessId: 'biz-1',
      sourceShopId: 'shop-b',
      sourceShopName: 'Shop B',
      destinationShopId: 'shop-a',
      destinationShopName: 'Shop A',
      items: [
        {
          productId: 'p2',
          productName: 'Red Bricks',
          sku: 'BRK-01',
          quantity: 5,
          unit: 'pcs',
          costPrice: 1000,
          sellingPrice: 1500,
        },
      ],
      totalItems: 1,
      totalQuantity: 5,
      status: 'completed',
      initiatedByUserId: 'user-b',
      initiatedByUserName: 'User B',
      initiatedAt: '2026-12-10T10:00:00',
      confirmedByUserId: 'user-a',
      confirmedByUserName: 'User A',
      confirmedAt: '2026-12-10T11:00:00',
      createdAt: '2026-12-10T10:00:00',
      updatedAt: '2026-12-10T11:00:00',
    },
    {
      id: 't3',
      transferNumber: 'TRF-2026-0003',
      businessId: 'biz-1',
      sourceShopId: 'shop-a',
      sourceShopName: 'Shop A',
      destinationShopId: 'shop-b',
      destinationShopName: 'Shop B',
      items: [
        {
          productId: 'p3',
          productName: 'Cancelled Paint',
          sku: 'PNT-01',
          quantity: 20,
          unit: 'buckets',
          costPrice: 2000,
          sellingPrice: 3000,
        },
      ],
      totalItems: 1,
      totalQuantity: 20,
      status: 'cancelled', // Must be excluded since stock was restored
      initiatedByUserId: 'user-a',
      initiatedByUserName: 'User A',
      initiatedAt: '2026-12-10T12:00:00',
      createdAt: '2026-12-10T12:00:00',
      updatedAt: '2026-12-10T12:05:00',
    },
  ];

  it('reconciles outgoing pending/completed and incoming completed transfers while excluding cancelled/rejected', () => {
    const res = reconcileShopTransfersForPeriod({
      transfers: sampleTransfers,
      shopId: 'shop-a',
      businessId: 'biz-1',
      startDate: '2026-12-10',
      endDate: '2026-12-10',
      userId: 'user-a',
    });

    assert.equal(res.outgoingCount, 1);
    assert.equal(res.outgoingUnits, 10);
    assert.equal(res.outgoingRetailValue, 65000);
    assert.equal(res.incomingCount, 1);
    assert.equal(res.incomingUnits, 5);
    assert.equal(res.incomingRetailValue, 7500);
    assert.equal(res.netUnitsDelta, -5);
    assert.equal(res.entries.length, 2);
  });

  it('does not count pending incoming transfers as added stock at destination shop until confirmed', () => {
    const resShopB = reconcileShopTransfersForPeriod({
      transfers: sampleTransfers,
      shopId: 'shop-b',
      businessId: 'biz-1',
      startDate: '2026-12-10',
      endDate: '2026-12-10',
    });

    // t1 is still pending incoming at Shop B (not received yet); t2 is outgoing completed from Shop B
    assert.equal(resShopB.incomingCount, 0);
    assert.equal(resShopB.outgoingCount, 1);
    assert.equal(resShopB.outgoingUnits, 5);
  });
});
