import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  filterKitchenCartItems,
  generateKitchenOrderTicketHtml,
} from './receiptPrinter';
import type { Business, Shop } from '../types/pos';

describe('Kitchen Order Ticket (KOT) utilities', () => {
  const sampleItems = [
    { product: { name: 'Grilled Catfish', unit: 'portion', categoryName: 'Barbecue' }, quantity: 2 },
    { product: { name: 'Heineken Bottle', unit: 'bottle', categoryName: 'Drinks' }, quantity: 4 },
    { product: { name: 'Goat Meat Pepper Soup', unit: 'bowl', categoryName: 'food' }, quantity: 1 },
    { product: { name: 'Small Chops Platter', unit: 'pack', categoryName: 'Finger Foods' }, quantity: 3 },
  ];

  it('filters only items matching selected kitchen categories (case-insensitive)', () => {
    const result = filterKitchenCartItems(sampleItems, ['Food', 'Barbecue', 'Finger Foods']);
    assert.equal(result.length, 3);
    assert.deepEqual(
      result.map((i) => i.name),
      ['Grilled Catfish', 'Goat Meat Pepper Soup', 'Small Chops Platter']
    );
  });

  it('returns empty array when kitchen categories list is empty or undefined', () => {
    assert.deepEqual(filterKitchenCartItems(sampleItems, []), []);
    assert.deepEqual(filterKitchenCartItems(sampleItems, undefined), []);
  });

  it('generates thermal KOT HTML with header, items, VIP badge, kitchen note, and no prices', () => {
    const shop = {
      id: 'shop-1',
      businessId: 'biz-1',
      name: 'SmartMind Lounge',
      enableKitchenOrderPrinting: true,
      kitchenCategoryNames: ['Barbecue', 'Food'],
      kitchenPrinterRouting: 'dedicated_printer',
    } as Shop;

    const business = {
      id: 'biz-1',
      name: 'SmartMind Hospitality',
      currencySymbol: '₦',
    } as Business;

    const html = generateKitchenOrderTicketHtml({
      shop,
      business,
      orderNumber: 'TAB-004',
      tableOrCustomerLabel: 'VIP Table 3',
      waiterName: 'Chidi',
      isVip: true,
      items: [
        { name: 'Grilled Catfish', quantity: 2, unit: 'portion', categoryName: 'Barbecue' },
        { name: 'Goat Meat Pepper Soup', quantity: 1, unit: 'bowl', categoryName: 'Food' },
      ],
      kitchenNote: 'Extra pepper, no onions',
      roundLabel: 'Round 2 (Add-on)',
      paperWidth: '80mm',
    });

    assert.match(html, /KITCHEN ORDER/i);
    assert.match(html, /VIP Table 3/);
    assert.match(html, /VIP SECTION/i);
    assert.match(html, /Chidi/);
    assert.match(html, /Round 2 \(Add-on\)/);
    assert.match(html, /Grilled Catfish/);
    assert.match(html, /2x/i);
    assert.match(html, /Extra pepper, no onions/);
    assert.doesNotMatch(html, /₦/);
  });
});
