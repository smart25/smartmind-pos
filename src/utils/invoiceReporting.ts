import type {
  DebtTransaction,
  Invoice,
  PaymentMethod,
  SaleLineItem,
  SaleTransaction,
  SinglePaymentMethod,
  SplitPaymentEntry,
} from '../types/pos';
import { buildCanonicalInvoicePaymentReference } from './invoiceDebtReconciliation';
import { isProformaInvoice } from './invoiceStockAndProforma';

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Returns true only for reportable commercial invoices (issued / active).
 * Proforma quotes, drafts, and cancelled invoices are strictly excluded
 * from sales, revenue, payment, tax, and End of Day reports.
 */
export function isReportableCommercialInvoice(inv: Invoice): boolean {
  if (!inv) return false;
  if (isProformaInvoice(inv)) return false;
  if (inv.invoiceNumber?.trim().toUpperCase().startsWith('PRO-')) return false;
  if (inv.status === 'cancelled' || inv.status === 'draft') return false;
  return true;
}

function normalizeSingleMethod(method?: PaymentMethod): SinglePaymentMethod {
  if (method === 'bank_transfer' || method === 'pos_card' || method === 'cash') {
    return method;
  }
  return 'cash';
}

/**
 * Extracts collected money on a commercial invoice grouped by tender
 * (`cash`, `bank_transfer`, `pos_card`), capped at `amountPaid` / `totalAmount`.
 * Falls back to `cash` if a legacy invoice has `amountPaid` with no payment records.
 */
export function extractInvoiceCollectedSplits(inv: Invoice): SplitPaymentEntry[] {
  const maxAllowed = Math.max(
    0,
    Math.min(
      round2(Number(inv.amountPaid || 0)),
      round2(Number(inv.totalAmount || 0))
    )
  );
  if (maxAllowed <= 0) return [];

  const totals: Record<SinglePaymentMethod, number> = {
    cash: 0,
    bank_transfer: 0,
    pos_card: 0,
  };

  let recordedSum = 0;
  for (const pmt of inv.payments ?? []) {
    const pmtAmt = Math.max(0, Number(pmt.amount || 0));
    if (pmtAmt <= 0) continue;

    if (Array.isArray(pmt.paymentSplits) && pmt.paymentSplits.length > 0) {
      for (const sp of pmt.paymentSplits) {
        const spAmt = Math.max(0, Number(sp.amount || 0));
        if (spAmt <= 0) continue;
        totals[sp.method] = round2(totals[sp.method] + spAmt);
        recordedSum = round2(recordedSum + spAmt);
      }
    } else {
      const m = normalizeSingleMethod(pmt.paymentMethod);
      totals[m] = round2(totals[m] + pmtAmt);
      recordedSum = round2(recordedSum + pmtAmt);
    }
  }

  // Legacy fallback: initial deposit recorded on amountPaid without a payments[] entry
  const unrecordedPaid = round2(maxAllowed - recordedSum);
  if (unrecordedPaid > 0) {
    totals.cash = round2(totals.cash + unrecordedPaid);
  }

  // Cap allocated splits so they never exceed maxAllowed
  let remaining = maxAllowed;
  const result: SplitPaymentEntry[] = [];
  const order: SinglePaymentMethod[] = ['cash', 'bank_transfer', 'pos_card'];
  for (const method of order) {
    const raw = round2(totals[method]);
    if (raw <= 0 || remaining <= 0) continue;
    const allocated = round2(Math.min(raw, remaining));
    if (allocated > 0) {
      result.push({ method, amount: allocated });
      remaining = round2(remaining - allocated);
    }
  }

  return result;
}

/**
 * Adapts a reportable commercial Invoice into a unified SaleTransaction shape
 * so All Transactions, Sales Summary, Reports, and PDF/CSV exports can include
 * invoices alongside POS receipts with accurate tender & balance accounting.
 */
export function commercialInvoiceToSaleTransaction(
  inv: Invoice,
  shopCode?: string
): SaleTransaction {
  const totalAmount = Math.max(0, round2(Number(inv.totalAmount || 0)));
  const amountPaid = Math.min(
    totalAmount,
    Math.max(0, round2(Number(inv.amountPaid || 0)))
  );
  const balanceRemaining = Math.max(0, round2(totalAmount - amountPaid));
  const splits = extractInvoiceCollectedSplits(inv);

  let paymentMethod: PaymentMethod = 'credit';
  let paymentSplits: SplitPaymentEntry[] | undefined;
  let paymentReference: string | undefined;

  if (amountPaid <= 0) {
    paymentMethod = 'credit';
    paymentSplits = undefined;
    paymentReference = 'Unpaid Invoice';
  } else if (balanceRemaining > 0) {
    paymentMethod = 'split_payment';
    paymentSplits = splits;
    paymentReference = 'Partial Invoice Payment';
  } else {
    if (splits.length === 1) {
      paymentMethod = splits[0].method;
      paymentSplits = undefined;
      const lastPmt = inv.payments?.[inv.payments.length - 1];
      paymentReference = lastPmt?.paymentReference?.trim() || 'Invoice Settled';
    } else if (splits.length > 1) {
      paymentMethod = 'split_payment';
      paymentSplits = splits;
      paymentReference = 'Multi-Tender Invoice Payment';
    } else {
      paymentMethod = 'cash';
      paymentSplits = undefined;
      paymentReference = 'Invoice Settled';
    }
  }

  const items: SaleLineItem[] = (inv.items ?? []).map((item, idx) => ({
    id: item.id || `${inv.id}-line-${idx + 1}`,
    productId: item.productId,
    sku: item.sku || '',
    barcode: item.barcode || '',
    productName: item.productName,
    unit: item.unit || 'Unit',
    unitPrice: Number(item.unitPrice || 0),
    costPrice: 0,
    quantity: Number(item.quantity || 0),
    lineTotal: Number(item.lineTotal ?? Number(item.unitPrice || 0) * Number(item.quantity || 0)),
  }));

  return {
    id: `inv-tx-${inv.id}`,
    shopId: inv.shopId,
    businessId: inv.businessId,
    receiptNumber: inv.invoiceNumber,
    terminalId: shopCode ? `INV-${shopCode}` : 'INVOICE',
    cashierUserId: inv.createdByUserId || 'staff',
    cashierName: inv.createdByName || 'Staff',
    createdAt: inv.createdAt || inv.issueDate,
    items,
    subtotal: Number(inv.subtotal ?? totalAmount),
    discountAmount: Number(inv.discountAmount || 0),
    taxRatePercent: Number(inv.taxRatePercent || 0),
    taxAmount: Number(inv.taxAmount || 0),
    vipSurchargePercent: inv.vipSurchargePercent,
    vipSurchargeAmount: inv.vipSurchargeAmount,
    totalAmount,
    amountTendered: amountPaid,
    changeDue: 0,
    paymentMethod,
    paymentReference,
    paymentSplits,
    creditCustomerId: inv.customerId,
    creditCustomerName: inv.customerName,
    creditCustomerPhone: inv.customerPhone,
    status: 'completed',
    syncStatus: 'synced',
    sourceType: 'invoice',
    sourceInvoiceId: inv.id,
    invoiceStatus: inv.status,
    invoiceAmountPaid: amountPaid,
    invoiceBalanceRemaining: balanceRemaining,
    notes: inv.notes,
  };
}

/**
 * Filters out proforma/draft/cancelled invoices and converts reportable
 * commercial invoices into unified SaleTransaction records.
 */
export function convertCommercialInvoicesToSaleTransactions(
  invoices: Invoice[],
  shopCode?: string
): SaleTransaction[] {
  return (invoices ?? [])
    .filter(isReportableCommercialInvoice)
    .map((inv) => commercialInvoiceToSaleTransaction(inv, shopCode));
}

/**
 * Identifies Debt Book deposit transactions that originate from a commercial
 * invoice payment so End of Day never double-counts the same payment.
 */
export function isDebtTransactionFromInvoice(
  tx: DebtTransaction,
  commercialInvoices: Invoice[]
): boolean {
  const txRef = tx.reference?.trim() || '';
  const txNotes = (tx.notes || '').toLowerCase();

  for (const inv of commercialInvoices) {
    const invNum = inv.invoiceNumber?.trim() || '';
    if (!invNum) continue;

    if (
      txRef === `${invNum}-PMT-INITIAL` ||
      txRef.startsWith(`${invNum}-PMT-`)
    ) {
      return true;
    }

    for (const pmt of inv.payments ?? []) {
      const canonical = buildCanonicalInvoicePaymentReference(invNum, pmt);
      if (txRef && txRef === canonical) {
        return true;
      }
      if (pmt.paymentReference && txRef === pmt.paymentReference.trim()) {
        return true;
      }
    }

    if (txNotes.includes(`invoice ${invNum.toLowerCase()}`)) {
      return true;
    }
  }

  return false;
}
