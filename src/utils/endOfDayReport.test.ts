import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { buildEndOfDayReportData } from './endOfDayReport';
import { canUserAccessView } from './posCalculations';
import type {
  DebtTransaction,
  ProductTransfer,
  SaleTransaction,
  User,
} from '../types/pos';

describe('End of Day (Z-Report) Module', () => {
  const cashierUser = {
    id: 'u-cashier',
    fullName: 'Ada Cashier',
    role: 'cashier',
    status: 'active',
    permissions: ['process_sales', 'view_shop_sales'],
  } as unknown as User;

  const managerUser = {
    id: 'u-manager',
    fullName: 'Emeka Manager',
    role: 'shop_manager',
    status: 'active',
    permissions: ['process_sales', 'view_shop_reports'],
  } as unknown as User;

  const ownerUser = {
    id: 'u-owner',
    fullName: 'Chief Owner',
    role: 'business_owner',
    status: 'active',
    permissions: ['view_business_reports', 'view_shop_reports'],
  } as unknown as User;

  it('blocks cashiers from accessing End of Day while allowing Managers & Owners', () => {
    assert.equal(canUserAccessView(cashierUser, 'end_of_day'), false);
    assert.equal(canUserAccessView(managerUser, 'end_of_day'), true);
    assert.equal(canUserAccessView(ownerUser, 'end_of_day'), true);
  });

  it('automatically aggregates cash, split payments, debt deposits, returns, and product transfers', () => {
    const sales: SaleTransaction[] = [
      {
        id: 's1',
        receiptNumber: 'RCP-001',
        shopId: 'shop-1',
        businessId: 'biz-1',
        cashierUserId: 'u-cashier',
        cashierName: 'Ada Cashier',
        items: [{ productId: 'p1', productName: 'Rice', sku: 'R1', quantity: 2, unitPrice: 5000, lineTotal: 10000 }],
        subtotal: 10000,
        discountAmount: 500,
        taxAmount: 0,
        totalAmount: 9500,
        paymentMethod: 'cash',
        status: 'completed',
        createdAt: '2026-12-10 09:30:00',
      } as unknown as SaleTransaction,
      {
        id: 's2',
        receiptNumber: 'RCP-002',
        shopId: 'shop-1',
        businessId: 'biz-1',
        cashierUserId: 'u-cashier',
        cashierName: 'Ada Cashier',
        items: [{ productId: 'p2', productName: 'Oil', sku: 'O1', quantity: 1, unitPrice: 12000, lineTotal: 12000 }],
        subtotal: 12000,
        discountAmount: 0,
        taxAmount: 0,
        totalAmount: 12000,
        paymentMethod: 'multiple',
        paymentSplits: [
          { method: 'cash', amount: 4000 },
          { method: 'pos_card', amount: 5000 },
          { method: 'bank_transfer', amount: 3000 },
        ],
        status: 'completed',
        createdAt: '2026-12-10 11:15:00',
      } as unknown as SaleTransaction,
      {
        id: 's3',
        receiptNumber: 'RCP-003',
        shopId: 'shop-1',
        businessId: 'biz-1',
        cashierUserId: 'u-manager',
        cashierName: 'Emeka Manager',
        items: [{ productId: 'p3', productName: 'Cement', sku: 'C1', quantity: 1, unitPrice: 7000, lineTotal: 7000 }],
        subtotal: 7000,
        discountAmount: 0,
        taxAmount: 0,
        totalAmount: 7000,
        paymentMethod: 'credit',
        status: 'completed',
        createdAt: '2026-12-10 14:00:00',
      } as unknown as SaleTransaction,
    ];

    const debtTransactions: DebtTransaction[] = [
      {
        id: 'dt1',
        customerId: 'c1',
        customerName: 'Bricks Buyer',
        shopId: 'shop-1',
        businessId: 'biz-1',
        type: 'deposit',
        amount: 7000,
        paymentMethod: 'bank_transfer',
        balanceAfter: 10000,
        recordedByUserId: 'u-cashier',
        recordedByName: 'Ada Cashier',
        createdAt: '2026-12-10 15:00:00',
      } as unknown as DebtTransaction,
    ];

    const transfers: ProductTransfer[] = [
      {
        id: 't1',
        transferNumber: 'TRF-2026-0001',
        businessId: 'biz-1',
        sourceShopId: 'shop-1',
        sourceShopName: 'Shop 1',
        destinationShopId: 'shop-2',
        destinationShopName: 'Shop 2',
        items: [{ productId: 'p1', productName: 'Rice', sku: 'R1', quantity: 3, unit: 'bags', costPrice: 4000, sellingPrice: 5000 }],
        totalItems: 1,
        totalQuantity: 3,
        status: 'pending',
        initiatedByUserId: 'u-cashier',
        initiatedByUserName: 'Ada Cashier',
        initiatedAt: '2026-12-10T16:00:00',
        createdAt: '2026-12-10T16:00:00',
        updatedAt: '2026-12-10T16:00:00',
      },
    ];

    // Whole shop EOD
    const wholeShop = buildEndOfDayReportData({
      shopId: 'shop-1',
      businessId: 'biz-1',
      sales,
      debtTransactions,
      transfers,
      businessUsers: [cashierUser, managerUser],
      dateYmd: '2026-12-10',
      staffUserId: 'all',
    });

    assert.equal(wholeShop.totalReceipts, 3);
    assert.equal(wholeShop.cashSales, 13500); // 9500 + 4000
    assert.equal(wholeShop.posCardSales, 5000);
    assert.equal(wholeShop.bankTransferSales, 3000);
    assert.equal(wholeShop.creditSales, 7000);
    assert.equal(wholeShop.debtTransferDeposits, 7000);
    assert.equal(wholeShop.totalExpectedCash, 13500);
    assert.equal(wholeShop.totalExpectedBankTransfer, 10000); // 3000 + 7000
    assert.equal(wholeShop.transferReconciliation.outgoingUnits, 3);
    assert.equal(wholeShop.staffRows.length, 2);

    // Individual cashier EOD (Ada Cashier only)
    const adaOnly = buildEndOfDayReportData({
      shopId: 'shop-1',
      businessId: 'biz-1',
      sales,
      debtTransactions,
      transfers,
      businessUsers: [cashierUser, managerUser],
      dateYmd: '2026-12-10',
      staffUserId: 'u-cashier',
    });

    assert.equal(adaOnly.staffFilterLabel, 'Ada Cashier');
    assert.equal(adaOnly.totalReceipts, 2);
    assert.equal(adaOnly.netSales, 21500);
    assert.equal(adaOnly.totalExpectedCash, 13500);
    assert.equal(adaOnly.totalExpectedPosCard, 5000);
    assert.equal(adaOnly.totalExpectedBankTransfer, 10000);
    assert.equal(adaOnly.transferReconciliation.outgoingUnits, 3);
  });
});
