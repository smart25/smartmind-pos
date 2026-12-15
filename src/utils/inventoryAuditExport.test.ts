import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { generateInventoryAuditCsvString } from './csvGenerator';
import type { Product } from '../types/pos';

describe('Auditor Inventory Export (CSV)', () => {
  it('exports active products sorted by name with valuations, stock status, physical count columns, and grand totals', () => {
    const products: Product[] = [
      {
        id: 'p1',
        shopId: 'shop-1',
        businessId: 'biz-1',
        sku: 'MILO-01',
        barcode: '12345678',
        name: 'Milo 500g Tin',
        categoryId: 'c1',
        categoryName: 'Beverages',
        unit: 'Tins',
        costPrice: 3000,
        sellingPrice: 3800,
        stockQuantity: 10,
        reorderLevel: 5,
        hasExpiry: true,
        expiryDate: '2027-05-01',
        isActive: true,
        updatedAt: '2026-12-15',
      },
      {
        id: 'p2',
        shopId: 'shop-1',
        businessId: 'biz-1',
        sku: 'SUG-01',
        barcode: '',
        name: 'Bua Sugar',
        categoryId: 'c1',
        categoryName: 'Groceries',
        unit: 'Packs',
        costPrice: 1200,
        sellingPrice: 1500,
        stockQuantity: 0,
        reorderLevel: 4,
        hasExpiry: false,
        isActive: true,
        updatedAt: '2026-12-15',
      },
    ];

    const csv = generateInventoryAuditCsvString({ products });
    const lines = csv.replace(/^\uFEFF/, '').split('\r\n');

    assert.equal(lines.length, 4); // header + 2 items + TOTAL
    assert.match(lines[0], /Physical Count,Variance$/);
    assert.match(lines[1], /Bua Sugar.*Out of Stock/);
    assert.match(lines[2], /Milo 500g Tin.*In Stock,3000\.00,3800\.00,30000\.00,38000\.00,2027-05-01/);
    assert.match(lines[3], /^TOTAL,,,2 Products,,,10,,,,,30000\.00,38000\.00/);
  });
});
