import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  buildExpiryNotifications,
  buildLowStockNotifications,
  countExpiryAlerts,
  countLowStockAlerts,
  pruneStaleAlertKeys,
  summarizeExpiryAlerts,
  summarizeUnifiedShopAlerts,
} from './expiryNotifications';
import type { Product } from '../types/pos';

describe('Product Expiry Notification Engine (30 / 14 / 7 Days & Expired)', () => {
  const today = '2026-12-10';

  const makeProduct = (
    id: string,
    name: string,
    expiryDate: string | null,
    stockQuantity: number,
    hasExpiry = true
  ): Product => ({
    id,
    shopId: 'shop-1',
    businessId: 'biz-1',
    name,
    sku: `SKU-${id}`,
    barcode: '',
    categoryId: 'cat-1',
    categoryName: 'General',
    costPrice: 100,
    sellingPrice: 150,
    stockQuantity,
    reorderLevel: 5,
    unit: 'packs',
    hasExpiry,
    expiryDate,
    isActive: true,
    updatedAt: '2026-12-10T00:00:00Z',
  });

  it('classifies products into Expired, 7-Day, 14-Day, and 30-Day milestones and ignores >30 days or zero stock', () => {
    const products: Product[] = [
      makeProduct('p1', 'Expired Milk', '2026-12-08', 5), // -2 days -> expired
      makeProduct('p2', 'Expiring Today Yogurt', '2026-12-10', 3), // 0 days -> expired
      makeProduct('p3', 'Paracetamol 7d', '2026-12-17', 12), // +7 days -> in_7_days
      makeProduct('p4', 'Vitamin C 14d', '2026-12-24', 20), // +14 days -> in_8_14_days
      makeProduct('p5', 'Biscuit Pack 30d', '2027-01-09', 15), // +30 days -> in_30_days
      makeProduct('p6', 'Safe Rice 45d', '2027-01-24', 50), // +45 days -> ignored
      makeProduct('p7', 'Sold Out Expired', '2026-12-01', 0), // 0 stock -> ignored
      makeProduct('p8', 'No Expiry Item', null, 10, false), // no expiry -> ignored
    ];

    const alerts = buildExpiryNotifications(products, today);
    assert.equal(alerts.length, 5);
    assert.deepEqual(
      alerts.map((a) => [a.productId, a.milestone]),
      [
        ['p1', 'expired'],
        ['p2', 'expired'],
        ['p3', 'in_7_days'],
        ['p4', 'in_8_14_days'],
        ['p5', 'in_30_days'],
      ]
    );

    const counts = countExpiryAlerts(alerts);
    assert.deepEqual(counts, {
      expired: 2,
      in7Days: 1,
      in14Days: 1,
      in30Days: 1,
      total: 5,
    });
  });

  it('generates distinct milestone keys as a product crosses 30d -> 14d -> 7d -> expired', () => {
    const prod = [makeProduct('p10', 'Amoxicillin', '2027-01-09', 10)];

    const at30 = buildExpiryNotifications(prod, '2026-12-10')[0];
    const at14 = buildExpiryNotifications(prod, '2026-12-26')[0];
    const at7 = buildExpiryNotifications(prod, '2027-01-02')[0];
    const at0 = buildExpiryNotifications(prod, '2027-01-09')[0];

    assert.equal(at30.milestone, 'in_30_days');
    assert.equal(at14.milestone, 'in_8_14_days');
    assert.equal(at7.milestone, 'in_7_days');
    assert.equal(at0.milestone, 'expired');

    const uniqueKeys = new Set([at30.key, at14.key, at7.key, at0.key]);
    assert.equal(uniqueKeys.size, 4);
  });

  it('prunes stale keys when stock is cleared or expiry date changes, and formats summary cleanly', () => {
    const active = buildExpiryNotifications(
      [makeProduct('p3', 'Paracetamol 7d', '2026-12-15', 4)],
      today
    );
    const saved = new Set([active[0].key, 'old-prod::2026-11-01::expired']);
    const pruned = pruneStaleAlertKeys(saved, active);
    assert.equal(pruned.size, 1);
    assert.ok(pruned.has(active[0].key));

    const summary = summarizeExpiryAlerts(active, 'Main Branch');
    assert.match(summary.title, /7-Day Expiry Alert/);
    assert.match(summary.body, /1 expiring in ≤7 days/);
    assert.match(summary.body, /Paracetamol 7d/);
  });

  it('triggers low_stock and out_of_stock alerts when stockQuantity hits reorderLevel and clears when restocked', () => {
    const products: Product[] = [
      { ...makeProduct('s1', 'Sugar Bag', null, 0, false), reorderLevel: 5 }, // out_of_stock
      { ...makeProduct('s2', 'Milo Tin', null, 5, false), reorderLevel: 5 }, // hits reorderLevel -> low_stock
      { ...makeProduct('s3', 'Peak Milk', null, 2, false), reorderLevel: 10 }, // below reorderLevel -> low_stock
      { ...makeProduct('s4', 'Flour Bag', null, 25, false), reorderLevel: 5 }, // healthy -> ignored
      { ...makeProduct('s5', 'No Reorder Item', null, 0, false), reorderLevel: 0 }, // reorderLevel 0 -> ignored
    ];

    const stockAlerts = buildLowStockNotifications(products);
    assert.equal(stockAlerts.length, 3);
    assert.deepEqual(
      stockAlerts.map((a) => [a.productId, a.milestone]),
      [
        ['s1', 'out_of_stock'],
        ['s3', 'low_stock'],
        ['s2', 'low_stock'],
      ]
    );

    const counts = countLowStockAlerts(stockAlerts);
    assert.deepEqual(counts, { outOfStock: 1, lowStock: 2, total: 3 });

    const unified = summarizeUnifiedShopAlerts({
      newExpiryAlerts: [],
      newLowStockAlerts: stockAlerts,
      shopName: 'Asaba Branch',
    });
    assert.match(unified.title, /Out of Stock Alert/);
    assert.match(unified.body, /1 out of stock, 2 at\/below reorder level/);
    assert.equal(unified.primaryTarget, 'low_stock');
  });
});
