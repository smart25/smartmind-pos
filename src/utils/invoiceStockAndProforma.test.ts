import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeInvoiceStockDeductions,
  convertProformaToCommercialInvoice,
  isProformaInvoice,
} from './invoiceStockAndProforma';
import type { Invoice, Product, User } from '../types/pos';

const actor: User = {
  id: 'usr-1',
  businessId: 'biz-1',
  username: 'owner',
  email: 'owner@example.com',
  fullName: 'Pinky Amaka',
  role: 'business_owner',
  roleLabel: 'Business Owner',
  assignedShopIds: ['shop-1'],
  permissions: [],
  status: 'active',
  createdAt: '2026-01-01',
  lastLoginAt: '2026-12-28',
};

const shopProducts: Product[] = [
  {
    id: 'prod-turkey',
    shopId: 'shop-1',
    businessId: 'biz-1',
    sku: 'TB-1007',
    barcode: '111',
    name: 'Turkey Big',
    categoryId: 'cat-1',
    categoryName: 'Protein',
    unit: 'pcs',
    costPrice: 5000,
    sellingPrice: 7000,
    stockQuantity: 10,
    reorderLevel: 3,
    isActive: true,
    updatedAt: '2026-12-28 09:00 AM',
  },
  {
    id: 'prod-eba',
    shopId: 'shop-1',
    businessId: 'biz-1',
    sku: 'EBA-1001',
    barcode: '222',
    name: 'Eba',
    categoryId: 'cat-2',
    categoryName: 'Swallow',
    unit: 'pcs',
    costPrice: 200,
    sellingPrice: 500,
    stockQuantity: 2,
    reorderLevel: 5,
    isActive: true,
    updatedAt: '2026-12-28 09:00 AM',
  },
];

const baseInvoice: Invoice = {
  id: 'inv-1',
  shopId: 'shop-1',
  businessId: 'biz-1',
  invoiceNumber: 'INV-PFF-20261228-001',
  documentType: 'commercial',
  issueDate: '2026-12-28',
  dueDate: '2027-01-04',
  customerName: 'Chidi Obi',
  customerPhone: '08012345678',
  items: [
    {
      id: 'l-1',
      productId: 'prod-turkey',
      sku: 'TB-1007',
      barcode: '111',
      productName: 'Turkey Big',
      unit: 'pcs',
      unitPrice: 7000,
      quantity: 3,
      lineTotal: 21000,
    },
    {
      id: 'l-2',
      productId: 'prod-turkey',
      sku: 'TB-1007',
      barcode: '111',
      productName: 'Turkey Big',
      unit: 'pcs',
      unitPrice: 7000,
      quantity: 1,
      lineTotal: 7000,
    },
    {
      id: 'l-3',
      productId: 'prod-eba',
      sku: 'EBA-1001',
      barcode: '222',
      productName: 'Eba',
      unit: 'pcs',
      unitPrice: 500,
      quantity: 5,
      lineTotal: 2500,
    },
    {
      id: 'l-custom',
      productId: 'custom-delivery',
      sku: 'CUSTOM',
      barcode: '',
      productName: 'Delivery Fee',
      unit: 'trip',
      unitPrice: 2000,
      quantity: 1,
      lineTotal: 2000,
    },
  ],
  subtotal: 32500,
  discountAmount: 0,
  taxRatePercent: 0,
  taxAmount: 0,
  totalAmount: 32500,
  amountPaid: 0,
  balanceRemaining: 32500,
  status: 'unpaid',
  createdByUserId: 'usr-1',
  createdByName: 'Pinky Amaka',
  createdAt: '2026-12-28 10:00 AM',
  updatedAt: '2026-12-28 10:00 AM',
};

describe('Proforma Invoices & Commercial Invoice Stock Deduction', () => {
  it('returns zero stock deductions for proforma quotes', () => {
    const proforma: Invoice = {
      ...baseInvoice,
      documentType: 'proforma',
      invoiceNumber: 'PRO-PFF-20261228-001',
      status: 'draft',
    };
    assert.equal(isProformaInvoice(proforma), true);
    const result = computeInvoiceStockDeductions({
      invoice: proforma,
      shopProducts,
      actor,
      timestampIso: '2026-12-28 10:05 AM',
      syncStatus: 'synced',
    });
    assert.equal(result.updatedProducts.length, 0);
    assert.equal(result.adjustments.length, 0);
  });

  it('deducts stock once per catalogue product, aggregates duplicate lines, clamps at 0, and ignores custom items', () => {
    const result = computeInvoiceStockDeductions({
      invoice: baseInvoice,
      shopProducts,
      actor,
      timestampIso: '2026-12-28 10:05 AM',
      syncStatus: 'synced',
    });
    assert.equal(result.updatedProducts.length, 2);

    const turkey = result.updatedProducts.find((p) => p.id === 'prod-turkey');
    assert.equal(turkey?.stockQuantity, 6); // 10 - (3 + 1)

    const eba = result.updatedProducts.find((p) => p.id === 'prod-eba');
    assert.equal(eba?.stockQuantity, 0); // clamped at 0 from 2 - 5

    const turkeyAdj = result.adjustments.find((a) => a.productId === 'prod-turkey');
    assert.equal(turkeyAdj?.quantityDelta, -4);
    assert.equal(turkeyAdj?.previousQuantity, 10);
    assert.equal(turkeyAdj?.newQuantity, 6);
    assert.match(turkeyAdj?.reason || '', /^Invoice INV-PFF-20261228-001/);

    // Never double-deducts if stockDeducted is already true
    const secondRun = computeInvoiceStockDeductions({
      invoice: { ...baseInvoice, stockDeducted: true },
      shopProducts: result.updatedProducts,
      actor,
      timestampIso: '2026-12-28 10:10 AM',
      syncStatus: 'synced',
    });
    assert.equal(secondRun.updatedProducts.length, 0);
    assert.equal(secondRun.adjustments.length, 0);
  });

  it('converts a proforma quote into a commercial invoice preserving reference and marking stockDeducted', () => {
    const proforma: Invoice = {
      ...baseInvoice,
      documentType: 'proforma',
      invoiceNumber: 'PRO-PFF-20261228-001',
      status: 'draft',
      stockDeducted: false,
    };
    const commercial = convertProformaToCommercialInvoice({
      proforma,
      newInvoiceNumber: 'INV-PFF-20261228-002',
      timestampIso: '2026-12-28 11:00 AM',
    });
    assert.equal(commercial.documentType, 'commercial');
    assert.equal(commercial.invoiceNumber, 'INV-PFF-20261228-002');
    assert.equal(commercial.convertedFromProformaNumber, 'PRO-PFF-20261228-001');
    assert.equal(commercial.status, 'unpaid');
    assert.equal(commercial.stockDeducted, true);
    assert.equal(commercial.balanceRemaining, commercial.totalAmount);
  });
});
