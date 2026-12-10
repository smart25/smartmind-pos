import type {
  DebtTransaction,
  ProductTransfer,
  SaleTransaction,
  User,
} from '../types/pos';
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
  // Debt Book deposits collected on this date
  debtDepositsTotal: number;
  debtCashDeposits: number;
  debtPosDeposits: number;
  debtTransferDeposits: number;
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

  // 2. Process Debt Book Deposits collected on dateYmd
  let debtCashDeposits = 0;
  let debtPosDeposits = 0;
  let debtTransferDeposits = 0;

  for (const tx of debtTransactions) {
    if (tx.shopId !== shopId || tx.businessId !== businessId) continue;
    if (tx.type !== 'deposit' || (tx.amount || 0) <= 0) continue;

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
      expectedCash: round2(row.cashSales + row.debtCashDeposits),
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
  const totalExpectedCash = round2(paymentTotals.cashSales + debtCashDeposits);
  const totalExpectedPosCard = round2(paymentTotals.posCardSales + debtPosDeposits);
  const totalExpectedBankTransfer = round2(
    paymentTotals.bankTransferSales + debtTransferDeposits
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
    totalExpectedCash,
    totalExpectedPosCard,
    totalExpectedBankTransfer,
    totalExpectedCollected,
    staffRows,
    transferReconciliation,
  };
}
