import type { Invoice, Product, StockAdjustment, User } from '../types/pos';

export function isProformaInvoice(
  inv: Pick<Invoice, 'documentType'> | null | undefined
): boolean {
  return inv?.documentType === 'proforma';
}

export function computeInvoiceStockDeductions(params: {
  invoice: Pick<
    Invoice,
    | 'shopId'
    | 'businessId'
    | 'invoiceNumber'
    | 'customerName'
    | 'documentType'
    | 'stockDeducted'
    | 'items'
  >;
  shopProducts: Product[];
  actor: User;
  timestampIso: string;
  syncStatus: StockAdjustment['syncStatus'];
}): { updatedProducts: Product[]; adjustments: StockAdjustment[] } {
  const { invoice, shopProducts, actor, timestampIso, syncStatus } = params;

  // Never deduct stock for Proforma Quotes or invoices already deducted
  if (isProformaInvoice(invoice) || invoice.stockDeducted === true) {
    return { updatedProducts: [], adjustments: [] };
  }

  // Aggregate quantities per matched catalogue product ID
  const qtyByProductId = new Map<string, number>();
  for (const line of invoice.items || []) {
    const pid = line.productId?.trim();
    const qty = Math.max(0, Math.floor(Number(line.quantity) || 0));
    if (!pid || qty <= 0) continue;
    const existsInShop = shopProducts.some(
      (p) => p.id === pid && p.shopId === invoice.shopId
    );
    if (!existsInShop) continue;
    qtyByProductId.set(pid, (qtyByProductId.get(pid) || 0) + qty);
  }

  const updatedProducts: Product[] = [];
  const adjustments: StockAdjustment[] = [];
  let idx = 0;

  for (const [productId, requestedQty] of qtyByProductId.entries()) {
    const prod = shopProducts.find(
      (p) => p.id === productId && p.shopId === invoice.shopId
    );
    if (!prod) continue;

    const previousQuantity = prod.stockQuantity;
    const newQuantity = Math.max(0, previousQuantity - requestedQty);
    const actualDelta = newQuantity - previousQuantity; // <= 0

    updatedProducts.push({
      ...prod,
      stockQuantity: newQuantity,
      updatedAt: timestampIso,
    });

    adjustments.push({
      id: `adj-inv-${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
      shopId: invoice.shopId,
      businessId: invoice.businessId,
      productId: prod.id,
      productName: prod.name,
      productSku: prod.sku,
      type: 'audit_correction',
      quantityDelta: actualDelta,
      previousQuantity,
      newQuantity,
      reason: `Invoice ${invoice.invoiceNumber} issued to ${invoice.customerName}`,
      referenceId: invoice.invoiceNumber,
      performedByUserId: actor.id,
      performedByName: actor.fullName,
      createdAt: timestampIso,
      syncStatus,
    });
    idx += 1;
  }

  return { updatedProducts, adjustments };
}

export function convertProformaToCommercialInvoice(params: {
  proforma: Invoice;
  newInvoiceNumber: string;
  timestampIso: string;
}): Invoice {
  const { proforma, newInvoiceNumber, timestampIso } = params;
  return {
    ...proforma,
    documentType: 'commercial',
    invoiceNumber: newInvoiceNumber,
    convertedFromProformaNumber: proforma.invoiceNumber,
    status: 'unpaid',
    amountPaid: 0,
    balanceRemaining: proforma.totalAmount,
    stockDeducted: true,
    updatedAt: timestampIso,
  };
}
