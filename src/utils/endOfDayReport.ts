import type {
  DebtTransaction,
  Invoice,
  ProductTransfer,
  SaleTransaction,
  User,
} from '../types/pos';
import {
  isDebtTransactionFromInvoice,
  isReportableCommercialInvoice,
} from './invoiceReporting';
import { extractSaleDateYmd } from './posCalculations';
import {
  extractTransferDateYmd,
  reconcileShopTransfersForPeriod,
  type ShopTransferReconciliationSummary,
} from './transferReconciliation';

export interface EndOfDayStaffRow {
  staffUserId: string;
  staffName: string;
  receiptCount: number;
  returnedCount: number;
  unitsSold: number;
  grossSales: number;
  discounts: number;
  refunds: number;
  netSales: number;
  cashSales: number;
  posCardSales: number;
  bankTransferSales: number;
  creditSales: number;
  debtCashDeposits: number;
  debtPosDeposits: number;
  debtTransferDeposits: number;
  invoiceCashPayments: number;
  invoicePosPayments: number;
  invoiceTransferPayments: number;
  invoiceCountIssued: number;
  invoiceTotalIssued: number;
  expectedCash: number;
  transfersOutUnits: number;
  transfersInUnits: number;
}

export interface EndOfDayReportData {
  dateYmd: string;
  staffFilterUserId: string;
  staffFilterLabel: string;
  totalReceipts: number;
  returnedReceiptsCount: number;
  totalUnitsSold: number;
  grossSales: number;
  totalDiscounts: number;
  totalTax: number;
  totalVipSurcharge: number;
  totalRefunds: number;
  netSales: number;
  // Payment breakdown from POS sales (including split payments)
  cashSales: number;
  posCardSales: number;
  bankTransferSales: number;
  creditSales: number;
  // Debt Book deposits collected on this date (excluding invoice payments)
  debtDepositsTotal: number;
  debtCashDeposits: number;
  debtPosDeposits: number;
  debtTransferDeposits: number;
  // Commercial invoices issued & payments collected on this date
  invoiceCountIssued: number;
  invoiceTotalIssued: number;
  invoicePaymentsTotal: number;
  invoiceCashPayments: number;
  invoicePosPayments: number;
  invoiceTransferPayments: number;
  // Total expected tenders to reconcile against physical cash & POS slips
  totalExpectedCash: number;
  totalExpectedPosCard: number;
  totalExpectedBankTransfer: number;
  totalExpectedCollected: number;
  // Per-staff breakdown & stock transfer reconciliation
  staffRows: EndOfDayStaffRow[];
  transferReconciliation: ShopTransferReconciliationSummary;
}

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function addPaymentAmounts(
  sale: SaleTransaction,
  target: {
    cashSales: number;
    posCardSales: number;
    bankTransferSales: number;
    creditSales: number;
  }
): void {
  if (sale.paymentSplits && sale.paymentSplits.length > 0) {
    for (const split of sale.paymentSplits) {
      const amt = Math.max(0, split.amount || 0);
      if (split.method === 'cash') target.cashSales = round2(target.cashSales + amt);
      else if (split.method === 'pos_card') target.posCardSales = round2(target.posCardSales + amt);
      else if (split.method === 'bank_transfer')
        target.bankTransferSales = round2(target.bankTransferSales + amt);
    }
    return;
  }

  const amt = Math.max(0, sale.totalAmount || 0);
  if (sale.paymentMethod === 'cash') target.cashSales = round2(target.cashSales + amt);
  else if (sale.paymentMethod === 'pos_card') target.posCardSales = round2(target.posCardSales + amt);
  else if (sale.paymentMethod === 'bank_transfer')
    target.bankTransferSales = round2(target.bankTransferSales + amt);
  else if (sale.paymentMethod === 'credit') target.creditSales = round2(target.creditSales + amt);
}

/**
 * Automatically compiles the End of Day (Z-Report) strictly from system records
 * for a shop on a given date (either Whole Shop or a specific Staff / Cashier).
 */
export function buildEndOfDayReportData(params: {
  shopId: string;
  businessId: string;
  sales: SaleTransaction[];
  debtTransactions: DebtTransaction[];
  transfers: ProductTransfer[];
  invoices?: Invoice[];
  businessUsers?: User[];
  dateYmd: string;
  staffUserId?: string;
}): EndOfDayReportData {
  const {
    shopId,
    businessId,
    sales,
    debtTransactions,
    transfers,
    invoices = [],
    businessUsers = [],
    dateYmd,
    staffUserId = 'all',
  } = params;

  const staffMap = new Map<string, EndOfDayStaffRow>();
  const ensureStaffRow = (id: string, name: string): EndOfDayStaffRow => {
    const key = id || name || 'unknown';
    const existing = staffMap.get(key);
    if (existing) return existing;
    const row: EndOfDayStaffRow = {
      staffUserId: key,
      staffName: name || 'Staff',
      receiptCount: 0,
      returnedCount: 0,
      unitsSold: 0,
      grossSales: 0,
      discounts: 0,
      refunds: 0,
      netSales: 0,
      cashSales: 0,
      posCardSales: 0,
      bankTransferSales: 0,
      creditSales: 0,
      debtCashDeposits: 0,
      debtPosDeposits: 0,
      debtTransferDeposits: 0,
      invoiceCashPayments: 0,
      invoicePosPayments: 0,
      invoiceTransferPayments: 0,
      invoiceCountIssued: 0,
      invoiceTotalIssued: 0,
      expectedCash: 0,
      transfersOutUnits: 0,
      transfersInUnits: 0,
    };
    staffMap.set(key, row);
    return row;
  };

  let totalReceipts = 0;
  let returnedReceiptsCount = 0;
  let totalUnitsSold = 0;
  let grossSales = 0;
  let totalDiscounts = 0;
  let totalTax = 0;
  let totalVipSurcharge = 0;
  let totalRefunds = 0;

  const paymentTotals = {
    cashSales: 0,
    posCardSales: 0,
    bankTransferSales: 0,
    creditSales: 0,
  };

  // 1. Process Shop Sales for dateYmd (and optional staffUserId)
  for (const sale of sales) {
    if (sale.shopId !== shopId || sale.businessId !== businessId) continue;
    const saleDate = extractSaleDateYmd(sale.createdAt);
    if (saleDate !== dateYmd) continue;

    if (
      staffUserId &&
      staffUserId !== 'all' &&
      sale.cashierUserId !== staffUserId &&
      sale.cashierName !== staffUserId
    ) {
      continue;
    }

    const row = ensureStaffRow(sale.cashierUserId, sale.cashierName);
    const statusStr = String(sale.status || '');
    const isReturned =
      statusStr === 'voided' || statusStr === 'returned' || statusStr === 'refunded';
    const units = sale.items.reduce((sum, i) => sum + (i.quantity || 0), 0);

    if (isReturned) {
      returnedReceiptsCount += 1;
      const refundAmt = Math.max(0, sale.totalAmount || 0);
      totalRefunds = round2(totalRefunds + refundAmt);
      row.returnedCount += 1;
      row.refunds = round2(row.refunds + refundAmt);
      continue;
    }

    totalReceipts += 1;
    totalUnitsSold += units;
    grossSales = round2(grossSales + (sale.subtotal || sale.totalAmount || 0));
    totalDiscounts = round2(totalDiscounts + (sale.discountAmount || 0));
    totalTax = round2(totalTax + (sale.taxAmount || 0));
    totalVipSurcharge = round2(totalVipSurcharge + (sale.vipSurchargeAmount || 0));

    addPaymentAmounts(sale, paymentTotals);

    row.receiptCount += 1;
    row.unitsSold += units;
    row.grossSales = round2(row.grossSales + (sale.subtotal || sale.totalAmount || 0));
    row.discounts = round2(row.discounts + (sale.discountAmount || 0));
    row.netSales = round2(row.netSales + (sale.totalAmount || 0));
    addPaymentAmounts(sale, row);
  }

  // 2a. Process Commercial Invoices issued & invoice payments collected on dateYmd
  const shopCommercialInvoices = invoices.filter(
    (inv) =>
      inv.shopId === shopId &&
      inv.businessId === businessId &&
      isReportableCommercialInvoice(inv)
  );

  let invoiceCountIssued = 0;
  let invoiceTotalIssued = 0;
  let invoiceCashPayments = 0;
  let invoicePosPayments = 0;
  let invoiceTransferPayments = 0;

  const addInvoiceTender = (
    method: string | undefined,
    amount: number,
    row: EndOfDayStaffRow
  ) => {
    const amt = Math.max(0, amount || 0);
    if (amt <= 0) return;
    if (method === 'pos_card') {
      invoicePosPayments = round2(invoicePosPayments + amt);
      row.invoicePosPayments = round2(row.invoicePosPayments + amt);
    } else if (method === 'bank_transfer') {
      invoiceTransferPayments = round2(invoiceTransferPayments + amt);
      row.invoiceTransferPayments = round2(row.invoiceTransferPayments + amt);
    } else {
      invoiceCashPayments = round2(invoiceCashPayments + amt);
      row.invoiceCashPayments = round2(row.invoiceCashPayments + amt);
    }
  };

  for (const inv of shopCommercialInvoices) {
    const invDate = extractTransferDateYmd(inv.createdAt || inv.issueDate);
    const creatorMatches =
      !staffUserId ||
      staffUserId === 'all' ||
      inv.createdByUserId === staffUserId ||
      inv.createdByName === staffUserId;

    if (invDate === dateYmd && creatorMatches) {
      invoiceCountIssued += 1;
      invoiceTotalIssued = round2(invoiceTotalIssued + (inv.totalAmount || 0));
      const creatorRow = ensureStaffRow(
        inv.createdByUserId || 'staff',
        inv.createdByName || 'Staff'
      );
      creatorRow.invoiceCountIssued += 1;
      creatorRow.invoiceTotalIssued = round2(
        creatorRow.invoiceTotalIssued + (inv.totalAmount || 0)
      );
    }

    const payments = inv.payments ?? [];
    if (payments.length > 0) {
      for (const pmt of payments) {
        const pmtDate = extractTransferDateYmd(pmt.recordedAt);
        if (pmtDate !== dateYmd) continue;

        const pmtRecorderMatches =
          !staffUserId ||
          staffUserId === 'all' ||
          pmt.recordedByUserId === staffUserId ||
          pmt.recordedByName === staffUserId;
        if (!pmtRecorderMatches) continue;

        const recorderRow = ensureStaffRow(
          pmt.recordedByUserId || inv.createdByUserId || 'staff',
          pmt.recordedByName || inv.createdByName || 'Staff'
        );

        if (Array.isArray(pmt.paymentSplits) && pmt.paymentSplits.length > 0) {
          for (const sp of pmt.paymentSplits) {
            addInvoiceTender(sp.method, sp.amount, recorderRow);
          }
        } else {
          addInvoiceTender(pmt.paymentMethod, pmt.amount, recorderRow);
        }
      }
    } else if ((inv.amountPaid || 0) > 0 && invDate === dateYmd && creatorMatches) {
      // Legacy fallback: amountPaid recorded with no payments[] entry
      const creatorRow = ensureStaffRow(
        inv.createdByUserId || 'staff',
        inv.createdByName || 'Staff'
      );
      addInvoiceTender('cash', inv.amountPaid, creatorRow);
    }
  }

  // 2b. Process Debt Book Deposits collected on dateYmd (excluding invoice payments to prevent double-counting)
  let debtCashDeposits = 0;
  let debtPosDeposits = 0;
  let debtTransferDeposits = 0;

  for (const tx of debtTransactions) {
    if (tx.shopId !== shopId || tx.businessId !== businessId) continue;
    if (tx.type !== 'deposit' || (tx.amount || 0) <= 0) continue;
    if (isDebtTransactionFromInvoice(tx, shopCommercialInvoices)) continue;

    const txDate = extractTransferDateYmd(tx.createdAt);
    if (txDate !== dateYmd) continue;

    if (
      staffUserId &&
      staffUserId !== 'all' &&
      tx.recordedByUserId !== staffUserId &&
      tx.recordedByName !== staffUserId
    ) {
      continue;
    }

    const row = ensureStaffRow(tx.recordedByUserId, tx.recordedByName);
    const amt = Math.max(0, tx.amount || 0);
    const method = tx.paymentMethod || 'cash';

    if (method === 'pos_card') {
      debtPosDeposits = round2(debtPosDeposits + amt);
      row.debtPosDeposits = round2(row.debtPosDeposits + amt);
    } else if (method === 'bank_transfer') {
      debtTransferDeposits = round2(debtTransferDeposits + amt);
      row.debtTransferDeposits = round2(row.debtTransferDeposits + amt);
    } else {
      debtCashDeposits = round2(debtCashDeposits + amt);
      row.debtCashDeposits = round2(row.debtCashDeposits + amt);
    }
  }

  // 3. Reconcile Product Transfers for dateYmd (and optional staffUserId)
  const transferReconciliation = reconcileShopTransfersForPeriod({
    transfers,
    shopId,
    businessId,
    startDate: dateYmd,
    endDate: dateYmd,
    userId: staffUserId,
  });

  for (const entry of transferReconciliation.entries) {
    const row = ensureStaffRow(entry.operatorUserId, entry.operatorUserName);
    if (entry.direction === 'outgoing') {
      row.transfersOutUnits += entry.totalUnits;
    } else {
      row.transfersInUnits += entry.totalUnits;
    }
  }

  // Finalize per-staff expected cash
  const staffRows = Array.from(staffMap.values())
    .map((row) => ({
      ...row,
      expectedCash: round2(
        row.cashSales + row.invoiceCashPayments + row.debtCashDeposits
      ),
    }))
    .sort((a, b) => b.netSales - a.netSales || a.staffName.localeCompare(b.staffName));

  const netSales = round2(
    paymentTotals.cashSales +
      paymentTotals.posCardSales +
      paymentTotals.bankTransferSales +
      paymentTotals.creditSales
  );
  const debtDepositsTotal = round2(
    debtCashDeposits + debtPosDeposits + debtTransferDeposits
  );
  const invoicePaymentsTotal = round2(
    invoiceCashPayments + invoicePosPayments + invoiceTransferPayments
  );
  const totalExpectedCash = round2(
    paymentTotals.cashSales + invoiceCashPayments + debtCashDeposits
  );
  const totalExpectedPosCard = round2(
    paymentTotals.posCardSales + invoicePosPayments + debtPosDeposits
  );
  const totalExpectedBankTransfer = round2(
    paymentTotals.bankTransferSales +
      invoiceTransferPayments +
      debtTransferDeposits
  );
  const totalExpectedCollected = round2(
    totalExpectedCash + totalExpectedPosCard + totalExpectedBankTransfer
  );

  let staffFilterLabel = 'All Staff (Whole Shop)';
  if (staffUserId && staffUserId !== 'all') {
    const userMatch = businessUsers.find((u) => u.id === staffUserId);
    const rowMatch = staffRows.find((r) => r.staffUserId === staffUserId);
    staffFilterLabel = userMatch?.fullName || rowMatch?.staffName || staffUserId;
  }

  return {
    dateYmd,
    staffFilterUserId: staffUserId,
    staffFilterLabel,
    totalReceipts,
    returnedReceiptsCount,
    totalUnitsSold,
    grossSales,
    totalDiscounts,
    totalTax,
    totalVipSurcharge,
    totalRefunds,
    netSales,
    cashSales: paymentTotals.cashSales,
    posCardSales: paymentTotals.posCardSales,
    bankTransferSales: paymentTotals.bankTransferSales,
    creditSales: paymentTotals.creditSales,
    debtDepositsTotal,
    debtCashDeposits,
    debtPosDeposits,
    debtTransferDeposits,
    invoiceCountIssued,
    invoiceTotalIssued,
    invoicePaymentsTotal,
    invoiceCashPayments,
    invoicePosPayments,
    invoiceTransferPayments,
    totalExpectedCash,
    totalExpectedPosCard,
    totalExpectedBankTransfer,
    totalExpectedCollected,
    staffRows,
    transferReconciliation,
  };
}
