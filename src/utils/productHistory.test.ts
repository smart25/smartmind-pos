import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildProductHistory } from './productHistory';
import type {
  Product,
  ProductTransfer,
  SaleTransaction,
  StockAdjustment,
} from '../types/pos';

const baseProduct: Product = {
  id: 'prod-1',
  shopId: 'shop-1',
  businessId: 'biz-1',
  sku: 'SKU-001',
  barcode: '1234567890',
  name: 'Vista XO',
  categoryId: 'cat-1',
  categoryName: 'Drinks',
  unit: 'Bottle',
  costPrice: 4500,
  sellingPrice: 9000,
  stockQuantity: 10,
  reorderLevel: 3,
  isActive: true,
  createdAt: '2026-12-01 09:00:00',
  updatedAt: '2026-12-26 12:00:00',
};

describe('Product History Timeline & Summary', () => {
  it('combines creation, restock, damage, price change, sales, and transfers in reverse chronological order with staff names', () => {
    const adjustments: StockAdjustment[] = [
      {
        id: 'a-1',
        shopId: 'shop-1',
        businessId: 'biz-1',
        productId: 'prod-1',
        productName: 'Vista XO',
        productSku: 'SKU-001',
        type: 'add_stock',
        quantityDelta: 6,
        previousQuantity: 0,
        newQuantity: 6,
        reason: 'Product created with 6 Bottle initial stock',
        performedByUserId: 'u-1',
        performedByName: 'Linda Owner',
        createdAt: '2026-12-01 09:00:00',
        syncStatus: 'synced',
      },
      {
        id: 'a-2',
        shopId: 'shop-1',
        businessId: 'biz-1',
        productId: 'prod-1',
        productName: 'Vista XO',
        productSku: 'SKU-001',
        type: 'restock',
        quantityDelta: 8,
        previousQuantity: 6,
        newQuantity: 14,
        reason: 'Supplier delivery',
        performedByUserId: 'u-2',
        performedByName: 'Emma Manager',
        createdAt: '2026-12-20 11:00:00',
        syncStatus: 'synced',
      },
      {
        id: 'a-3',
        shopId: 'shop-1',
        businessId: 'biz-1',
        productId: 'prod-1',
        productName: 'Vista XO',
        productSku: 'SKU-001',
        type: 'damage_spoilage',
        quantityDelta: -1,
        previousQuantity: 14,
        newQuantity: 13,
        reason: 'Broken bottle',
        performedByUserId: 'u-2',
        performedByName: 'Emma Manager',
        createdAt: '2026-12-24 14:00:00',
        syncStatus: 'synced',
      },
      {
        id: 'a-4',
        shopId: 'shop-1',
        businessId: 'biz-1',
        productId: 'prod-1',
        productName: 'Vista XO',
        productSku: 'SKU-001',
        type: 'audit_correction',
        quantityDelta: 0,
        previousQuantity: 13,
        newQuantity: 13,
        reason: 'Selling price changed: ₦8,500.00 -> ₦9,000.00',
        performedByUserId: 'u-1',
        performedByName: 'Linda Owner',
        createdAt: '2026-12-26 08:30:00',
        syncStatus: 'synced',
      },
      {
        id: 'a-ignored',
        shopId: 'shop-1',
        businessId: 'biz-1',
        productId: 'prod-1',
        productName: 'Vista XO',
        productSku: 'SKU-001',
        type: 'sale_deduction',
        quantityDelta: -2,
        previousQuantity: 13,
        newQuantity: 11,
        reason: 'Sale deduction',
        performedByUserId: 'u-3',
        performedByName: 'Ada Cashier',
        createdAt: '2026-12-26 10:00:00',
        syncStatus: 'synced',
      },
    ];

    const sales: SaleTransaction[] = [
      {
        id: 's-1',
        receiptNumber: 'SHP-2026-001',
        shopId: 'shop-1',
        businessId: 'biz-1',
        terminalId: 'POS-1',
        cashierUserId: 'u-3',
        cashierName: 'Ada Cashier',
        items: [
          {
            id: 'line-1',
            productId: 'prod-1',
            productName: 'Vista XO',
            sku: 'SKU-001',
            barcode: '1234567890',
            unit: 'Bottle',
            costPrice: 4500,
            unitPrice: 9000,
            quantity: 2,
            lineTotal: 18000,
          },
        ],
        subtotal: 18000,
        discountAmount: 0,
        taxRatePercent: 0,
        taxAmount: 0,
        totalAmount: 18000,
        paymentMethod: 'cash',
        amountTendered: 20000,
        changeDue: 2000,
        status: 'completed_demo',
        syncStatus: 'synced',
        createdAt: '2026-12-26 10:00:00',
      },
    ];

    const transfers: ProductTransfer[] = [
      {
        id: 't-1',
        transferNumber: 'TRF-001',
        businessId: 'biz-1',
        sourceShopId: 'shop-2',
        sourceShopName: 'Warehouse',
        destinationShopId: 'shop-1',
        destinationShopName: 'Main Branch',
        items: [
          {
            productId: 'prod-1',
            productName: 'Vista XO',
            sku: 'SKU-001',
            unit: 'Bottle',
            quantity: 3,
          },
        ],
        totalItems: 1,
        totalQuantity: 3,
        status: 'completed',
        initiatedByUserId: 'u-2',
        initiatedByUserName: 'Emma Manager',
        initiatedAt: '2026-12-25 12:00:00',
        confirmedByUserId: 'u-1',
        confirmedByUserName: 'Linda Owner',
        confirmedAt: '2026-12-25 15:00:00',
        createdAt: '2026-12-25 12:00:00',
        updatedAt: '2026-12-25 15:00:00',
      },
      {
        id: 't-2',
        transferNumber: 'TRF-002',
        businessId: 'biz-1',
        sourceShopId: 'shop-1',
        sourceShopName: 'Main Branch',
        destinationShopId: 'shop-3',
        destinationShopName: 'Annex',
        items: [
          {
            productId: 'prod-1',
            productName: 'Vista XO',
            sku: 'SKU-001',
            unit: 'Bottle',
            quantity: 4,
          },
        ],
        totalItems: 1,
        totalQuantity: 4,
        status: 'pending',
        initiatedByUserId: 'u-2',
        initiatedByUserName: 'Emma Manager',
        initiatedAt: '2026-12-26 11:00:00',
        createdAt: '2026-12-26 11:00:00',
        updatedAt: '2026-12-26 11:00:00',
      },
    ];

    const result = buildProductHistory({
      product: baseProduct,
      adjustments,
      sales,
      transfers,
      shopId: 'shop-1',
      period: 'all',
      todayYmd: '2026-12-26',
      currencySymbol: '₦',
    });

    assert.equal(result.events.length, 7);
    assert.equal(result.events[0].kind, 'transfer_out');
    assert.equal(result.events[0].performedByName, 'Emma Manager');
    assert.equal(result.events[1].kind, 'sale');
    assert.equal(result.events[1].performedByName, 'Ada Cashier');
    assert.equal(result.events[2].kind, 'price_change');
    assert.equal(result.events[3].kind, 'transfer_in');
    assert.equal(result.events[3].performedByName, 'Linda Owner');
    assert.equal(result.events[4].kind, 'damage_spoilage');
    assert.equal(result.events[5].kind, 'restock');
    assert.equal(result.events[6].kind, 'created');
    assert.equal(result.events[6].performedByName, 'Linda Owner');
    assert.equal(result.unitsSold, 2);
    assert.equal(result.totalSalesValue, 18000);
    assert.equal(result.unitsDamaged, 1);
    assert.equal(result.damagedValue, 4500);
    // restocked: 6 (created) + 8 (restock) + 3 (transfer_in) = 17
    assert.equal(result.unitsRestocked, 17);
  });

  it('filters by period and emits fallback creation event for legacy products', () => {
    const adjustments: StockAdjustment[] = [
      {
        id: 'old-1',
        shopId: 'shop-1',
        businessId: 'biz-1',
        productId: 'prod-1',
        productName: 'Vista XO',
        productSku: 'SKU-001',
        type: 'restock',
        quantityDelta: 5,
        previousQuantity: 0,
        newQuantity: 5,
        reason: 'Old restock',
        performedByUserId: 'u-1',
        performedByName: 'Linda Owner',
        createdAt: '2026-11-01 10:00:00',
        syncStatus: 'synced',
      },
      {
        id: 'today-1',
        shopId: 'shop-1',
        businessId: 'biz-1',
        productId: 'prod-1',
        productName: 'Vista XO',
        productSku: 'SKU-001',
        type: 'restock',
        quantityDelta: 4,
        previousQuantity: 5,
        newQuantity: 9,
        reason: 'Today restock',
        performedByUserId: 'u-2',
        performedByName: 'Emma Manager',
        createdAt: '2026-12-26 09:00:00',
        syncStatus: 'synced',
      },
    ];

    const allResult = buildProductHistory({
      product: baseProduct,
      adjustments,
      sales: [],
      transfers: [],
      shopId: 'shop-1',
      period: 'all',
      todayYmd: '2026-12-26',
      currencySymbol: '₦',
    });
    assert.equal(allResult.events.length, 3);
    assert.ok(allResult.events.some((e) => e.kind === 'created' && e.performedByName === 'System Record'));

    const todayResult = buildProductHistory({
      product: baseProduct,
      adjustments,
      sales: [],
      transfers: [],
      shopId: 'shop-1',
      period: 'today',
      todayYmd: '2026-12-26',
      currencySymbol: '₦',
    });
    assert.equal(todayResult.events.length, 1);
    assert.equal(todayResult.unitsRestocked, 4);

    const sevenDayResult = buildProductHistory({
      product: baseProduct,
      adjustments,
      sales: [],
      transfers: [],
      shopId: 'shop-1',
      period: '7d',
      todayYmd: '2026-12-26',
      currencySymbol: '₦',
    });
    assert.equal(sevenDayResult.events.length, 1);

    const thirtyDayResult = buildProductHistory({
      product: baseProduct,
      adjustments,
      sales: [],
      transfers: [],
      shopId: 'shop-1',
      period: '30d',
      todayYmd: '2026-12-26',
      currencySymbol: '₦',
    });
    assert.equal(thirtyDayResult.events.length, 2); // today-1 (12-26) + fallback created (12-01)
  });
});
