import React, { useMemo, useState } from 'react';
import {
  Calendar,
  Printer,
  Download,
  Banknote,
  CreditCard,
  Landmark,
  BookOpen,
  ReceiptText,
  UserCheck,
  AlertTriangle,
  CheckCircle2,
  ShieldCheck,
  Loader2,
} from 'lucide-react';
import type {
  Business,
  DebtTransaction,
  Invoice,
  ProductTransfer,
  SaleTransaction,
  Shop,
  User,
} from '../types/pos';
import { isReportableCommercialInvoice } from '../utils/invoiceReporting';
import {
  formatCurrency,
  getDateRangeBoundsForPreset,
  getTodayYmd,
} from '../utils/posCalculations';
import { buildEndOfDayReportData } from '../utils/endOfDayReport';
import { printEndOfDayZReport } from '../utils/receiptPrinter';
import { downloadEndOfDayPdf } from '../utils/pdfGenerator';
import { TransferReconciliationCard } from '../components/reports/TransferReconciliationCard';

interface EndOfDayPageProps {
  business: Business;
  shop: Shop;
  currentUser: User;
  businessUsers: User[];
  shopSales: SaleTransaction[];
  shopInvoices?: Invoice[];
  shopDebtTransactions: DebtTransaction[];
  transfers: ProductTransfer[];
}

export const EndOfDayPage: React.FC<EndOfDayPageProps> = ({
  business,
  shop,
  currentUser,
  businessUsers,
  shopSales,
  shopInvoices = [],
  shopDebtTransactions,
  transfers,
}) => {
  const symbol = business.currencySymbol || '₦';
  const todayYmd = useMemo(() => getTodayYmd(), []);
  const yesterdayYmd = useMemo(
    () => getDateRangeBoundsForPreset('yesterday', todayYmd).startDate,
    [todayYmd]
  );

  const [selectedDate, setSelectedDate] = useState<string>(todayYmd);
  const [selectedStaffId, setSelectedStaffId] = useState<string>('all');
  const [isPrinting, setIsPrinting] = useState<boolean>(false);
  const [printStatus, setPrintStatus] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Build selectable staff list from business users + anyone who transacted on this shop
  const staffOptions = useMemo(() => {
    const map = new Map<string, string>();
    for (const u of businessUsers) {
      if (u.businessId === business.id && u.id && u.fullName) {
        map.set(u.id, u.fullName);
      }
    }
    for (const s of shopSales) {
      if (s.cashierUserId && s.cashierName) {
        map.set(s.cashierUserId, s.cashierName);
      }
    }
    for (const dt of shopDebtTransactions) {
      if (dt.recordedByUserId && dt.recordedByName) {
        map.set(dt.recordedByUserId, dt.recordedByName);
      }
    }
    for (const inv of shopInvoices) {
      if (!isReportableCommercialInvoice(inv)) continue;
      if (inv.createdByUserId && inv.createdByName) {
        map.set(inv.createdByUserId, inv.createdByName);
      }
      for (const pmt of inv.payments ?? []) {
        if (pmt.recordedByUserId && pmt.recordedByName) {
          map.set(pmt.recordedByUserId, pmt.recordedByName);
        }
      }
    }
    return Array.from(map.entries())
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [businessUsers, business.id, shopSales, shopInvoices, shopDebtTransactions]);

  const report = useMemo(
    () =>
      buildEndOfDayReportData({
        shopId: shop.id,
        businessId: business.id,
        sales: shopSales,
        invoices: shopInvoices,
        debtTransactions: shopDebtTransactions,
        transfers,
        businessUsers,
        dateYmd: selectedDate,
        staffUserId: selectedStaffId,
      }),
    [
      shop.id,
      business.id,
      shopSales,
      shopInvoices,
      shopDebtTransactions,
      transfers,
      businessUsers,
      selectedDate,
      selectedStaffId,
    ]
  );

  // Check if any open/unpaid POS Bar & Table tabs exist on this terminal for this shop
  const openTabsCount = useMemo(() => {
    if (typeof window === 'undefined') return 0;
    try {
      let count = 0;
      for (let i = 0; i < window.localStorage.length; i += 1) {
        const key = window.localStorage.key(i);
        if (!key || !key.startsWith('smartmind_pos_draft_') || !key.endsWith(`_${shop.id}`)) {
          continue;
        }
        const raw = window.localStorage.getItem(key);
        if (!raw) continue;
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed?.tabs)) {
          count += parsed.tabs.filter(
            (t: any) => Array.isArray(t?.cart) && t.cart.length > 0
          ).length;
        }
      }
      return count;
    } catch {
      return 0;
    }
  }, [shop.id]);

  const handlePrintReport = async (overrideStaffId?: string) => {
    setIsPrinting(true);
    setPrintStatus(null);
    try {
      const targetReport =
        overrideStaffId && overrideStaffId !== selectedStaffId
          ? buildEndOfDayReportData({
              shopId: shop.id,
              businessId: business.id,
              sales: shopSales,
              invoices: shopInvoices,
              debtTransactions: shopDebtTransactions,
              transfers,
              businessUsers,
              dateYmd: selectedDate,
              staffUserId: overrideStaffId,
            })
          : report;

      const res = await printEndOfDayZReport({
        report: targetReport,
        shop,
        business,
        generatedByName: currentUser.fullName,
      });

      if (res.success) {
        setPrintStatus({
          type: 'success',
          message: `End of Day Z-Report sent to ${res.printerName} (${targetReport.staffFilterLabel}).`,
        });
      } else {
        setPrintStatus({
          type: 'error',
          message: res.failureReason || 'Could not print End of Day Z-Report.',
        });
      }
    } finally {
      setIsPrinting(false);
    }
  };

  const handleDownloadPdf = (overrideStaffId?: string) => {
    try {
      const targetReport =
        overrideStaffId && overrideStaffId !== selectedStaffId
          ? buildEndOfDayReportData({
              shopId: shop.id,
              businessId: business.id,
              sales: shopSales,
              invoices: shopInvoices,
              debtTransactions: shopDebtTransactions,
              transfers,
              businessUsers,
              dateYmd: selectedDate,
              staffUserId: overrideStaffId,
            })
          : report;

      downloadEndOfDayPdf({
        report: targetReport,
        shop,
        business,
        generatedByName: currentUser.fullName,
      });

      setPrintStatus({
        type: 'success',
        message: `End of Day PDF downloaded (${targetReport.staffFilterLabel} · ${targetReport.dateYmd}).`,
      });
    } catch (err) {
      setPrintStatus({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Could not download End of Day PDF.',
      });
    }
  };

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-5">
      {/* Header & Controls */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-800">
                <ShieldCheck className="w-3.5 h-3.5" />
                Manager / Accounts Only
              </span>
              <span className="text-xs font-mono text-slate-500">
                {shop.name} ({shop.code})
              </span>
            </div>
            <h2 className="text-lg font-display font-bold text-slate-900 mt-1">
              End of Day (Z-Report) Reconciliation
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Automatically extracted from system transactions — compare directly against physical cash and POS terminal slips handed over by staff.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => handleDownloadPdf()}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm transition cursor-pointer shrink-0"
            >
              <Download className="w-4 h-4" />
              <span>Download PDF</span>
            </button>
            <button
              type="button"
              onClick={() => void handlePrintReport()}
              disabled={isPrinting}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-bold shadow-sm transition cursor-pointer disabled:opacity-60 shrink-0"
            >
              {isPrinting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Printer className="w-4 h-4" />
              )}
              <span>Print End of Day (Z-Report)</span>
            </button>
          </div>
        </div>

        {/* Date & Staff Filters */}
        <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1.5 bg-slate-50 border border-slate-200 rounded-lg p-1">
            <button
              type="button"
              onClick={() => setSelectedDate(todayYmd)}
              className={`px-3 py-1 rounded-md text-xs font-semibold transition cursor-pointer ${
                selectedDate === todayYmd
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Today
            </button>
            <button
              type="button"
              onClick={() => setSelectedDate(yesterdayYmd)}
              className={`px-3 py-1 rounded-md text-xs font-semibold transition cursor-pointer ${
                selectedDate === yesterdayYmd
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Yesterday
            </button>
          </div>

          <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-3 py-1.5">
            <Calendar className="w-3.5 h-3.5 text-slate-400" />
            <input
              type="date"
              aria-label="End of Day Business Date"
              value={selectedDate}
              onChange={(e) => setSelectedDate(e.target.value || todayYmd)}
              className="text-xs font-mono font-semibold text-slate-800 focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-lg px-3 py-1.5">
            <UserCheck className="w-3.5 h-3.5 text-emerald-700" />
            <select
              aria-label="Select Staff for End of Day"
              value={selectedStaffId}
              onChange={(e) => setSelectedStaffId(e.target.value)}
              className="text-xs font-semibold text-slate-800 bg-transparent focus:outline-none cursor-pointer pr-1"
            >
              <option value="all">All Staff (Whole Shop)</option>
              {staffOptions.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </div>

          {selectedStaffId !== 'all' && (
            <button
              type="button"
              onClick={() => setSelectedStaffId('all')}
              className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 underline underline-offset-2 cursor-pointer"
            >
              Show Whole Shop
            </button>
          )}
        </div>

        {printStatus && (
          <div
            className={`px-3.5 py-2.5 rounded-xl border text-xs font-medium flex items-center gap-2 ${
              printStatus.type === 'success'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}
          >
            {printStatus.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0" />
            )}
            <span>{printStatus.message}</span>
          </div>
        )}
      </div>

      {/* Open Table Tabs Warning */}
      {openTabsCount > 0 && selectedDate === todayYmd && (
        <div className="bg-amber-50 border border-amber-300 rounded-xl px-4 py-3 flex items-start gap-3 text-xs text-amber-950">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
          <div>
            <p className="font-bold">
              {openTabsCount} Open / Unpaid POS Cart or Table Tab{openTabsCount === 1 ? '' : 's'} Detected
            </p>
            <p className="text-amber-900/90 mt-0.5">
              There are still unpaid items sitting in active POS tabs on this terminal. Ensure all open table tabs are settled before finalizing the day.
            </p>
          </div>
        </div>
      )}

      {/* Expected Tender Reconciliation KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-emerald-200 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-emerald-800">
            <span>Expected Cash</span>
            <Banknote className="w-4 h-4 text-emerald-600" />
          </div>
          <p className="text-2xl font-display font-bold font-mono tabular-nums text-slate-900 mt-2">
            {formatCurrency(report.totalExpectedCash, symbol)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            Cash sales: {formatCurrency(report.cashSales, symbol)}
            {report.invoiceCashPayments > 0
              ? ` + Inv: ${formatCurrency(report.invoiceCashPayments, symbol)}`
              : ''}
            {report.debtCashDeposits > 0
              ? ` + Debt: ${formatCurrency(report.debtCashDeposits, symbol)}`
              : ''}
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
            <span>Expected POS / Card</span>
            <CreditCard className="w-4 h-4 text-indigo-600" />
          </div>
          <p className="text-2xl font-display font-bold font-mono tabular-nums text-slate-900 mt-2">
            {formatCurrency(report.totalExpectedPosCard, symbol)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            {report.invoicePosPayments > 0 || report.debtPosDeposits > 0
              ? `Sales: ${formatCurrency(report.posCardSales, symbol)}${
                  report.invoicePosPayments > 0
                    ? ` + Inv: ${formatCurrency(report.invoicePosPayments, symbol)}`
                    : ''
                }${
                  report.debtPosDeposits > 0
                    ? ` + Debt: ${formatCurrency(report.debtPosDeposits, symbol)}`
                    : ''
                }`
              : 'Match against POS terminal batch slip'}
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
            <span>Expected Bank Transfer</span>
            <Landmark className="w-4 h-4 text-sky-600" />
          </div>
          <p className="text-2xl font-display font-bold font-mono tabular-nums text-slate-900 mt-2">
            {formatCurrency(report.totalExpectedBankTransfer, symbol)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            Sales: {formatCurrency(report.bankTransferSales, symbol)}
            {report.invoiceTransferPayments > 0
              ? ` + Inv: ${formatCurrency(report.invoiceTransferPayments, symbol)}`
              : ''}
            {report.debtTransferDeposits > 0
              ? ` + Debt: ${formatCurrency(report.debtTransferDeposits, symbol)}`
              : ''}
          </p>
        </div>

        <div className="bg-white rounded-xl border border-slate-200 p-4 shadow-xs">
          <div className="flex items-center justify-between text-xs font-semibold text-slate-700">
            <span>Credit Sales (Debt Book)</span>
            <BookOpen className="w-4 h-4 text-amber-600" />
          </div>
          <p className="text-2xl font-display font-bold font-mono tabular-nums text-slate-900 mt-2">
            {formatCurrency(report.creditSales, symbol)}
          </p>
          <p className="text-[11px] text-slate-500 mt-1">
            Sold on credit (no cash collected today)
          </p>
        </div>
      </div>

      {/* Sales & Collection Summary Card */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="bg-white rounded-xl border border-slate-200 p-5 space-y-3">
          <h3 className="text-sm font-display font-bold text-slate-900 flex items-center gap-2">
            <ReceiptText className="w-4 h-4 text-emerald-700" />
            <span>Sales Breakdown — {report.staffFilterLabel}</span>
          </h3>
          <div className="space-y-2 text-xs font-mono">
            <div className="flex justify-between text-slate-600">
              <span>Completed Receipts</span>
              <span className="font-bold text-slate-900">
                {report.totalReceipts} ({report.totalUnitsSold} units)
              </span>
            </div>
            <div className="flex justify-between text-slate-600">
              <span>Gross Sales (Before Discount)</span>
              <span>{formatCurrency(report.grossSales, symbol)}</span>
            </div>
            <div className="flex justify-between text-emerald-700">
              <span>Total Discounts Given</span>
              <span>−{formatCurrency(report.totalDiscounts, symbol)}</span>
            </div>
            {report.totalTax > 0 && (
              <div className="flex justify-between text-slate-600">
                <span>VAT / Tax</span>
                <span>{formatCurrency(report.totalTax, symbol)}</span>
              </div>
            )}
            {report.totalVipSurcharge > 0 && (
              <div className="flex justify-between text-purple-700">
                <span>VIP Section Surcharge</span>
                <span>{formatCurrency(report.totalVipSurcharge, symbol)}</span>
              </div>
            )}
            {report.totalRefunds > 0 && (
              <div className="flex justify-between text-rose-700">
                <span>Returns / Refunds ({report.returnedReceiptsCount})</span>
                <span>−{formatCurrency(report.totalRefunds, symbol)}</span>
              </div>
            )}
            {report.invoiceCountIssued > 0 && (
              <div className="flex justify-between text-indigo-700">
                <span>
                  Commercial Invoices Issued ({report.invoiceCountIssued})
                </span>
                <span>{formatCurrency(report.invoiceTotalIssued, symbol)}</span>
              </div>
            )}
            <div className="flex justify-between pt-2.5 border-t border-slate-200 text-sm font-bold text-slate-900">
              <span>Net Sales (Incl. Credit)</span>
              <span>{formatCurrency(report.netSales, symbol)}</span>
            </div>
          </div>
        </div>

        <div className="bg-slate-900 text-white rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-display font-bold flex items-center justify-between">
            <span>Total Expected Collection (Cash + POS + Transfer)</span>
            <span className="text-[11px] font-mono font-normal text-slate-400">
              {report.dateYmd}
            </span>
          </h3>
          <p className="text-3xl font-display font-bold font-mono tabular-nums text-emerald-400">
            {formatCurrency(report.totalExpectedCollected, symbol)}
          </p>
          <div className="space-y-1.5 text-xs font-mono text-slate-300 pt-2 border-t border-slate-800">
            <div className="flex justify-between">
              <span>Physical Cash Expected</span>
              <span className="font-bold text-white">
                {formatCurrency(report.totalExpectedCash, symbol)}
              </span>
            </div>
            <div className="flex justify-between">
              <span>POS / Card Slips Expected</span>
              <span className="font-bold text-white">
                {formatCurrency(report.totalExpectedPosCard, symbol)}
              </span>
            </div>
            <div className="flex justify-between">
              <span>Bank Transfer Alerts Expected</span>
              <span className="font-bold text-white">
                {formatCurrency(report.totalExpectedBankTransfer, symbol)}
              </span>
            </div>
            {report.invoicePaymentsTotal > 0 && (
              <div className="flex justify-between text-indigo-300 pt-1">
                <span>Includes Invoice Payments</span>
                <span>{formatCurrency(report.invoicePaymentsTotal, symbol)}</span>
              </div>
            )}
            {report.debtDepositsTotal > 0 && (
              <div className="flex justify-between text-emerald-300 pt-1">
                <span>Includes Debt Book Deposits</span>
                <span>{formatCurrency(report.debtDepositsTotal, symbol)}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Per-Staff Breakdown Table */}
      <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
        <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-display font-bold text-slate-900">
              Per-Staff End of Day Breakdown
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Click any staff member to view or print their individual End of Day Z-Report.
            </p>
          </div>
          <span className="text-xs font-mono text-slate-500">
            {report.staffRows.length} active staff
          </span>
        </div>

        {report.staffRows.length === 0 ? (
          <div className="px-5 py-8 text-center text-xs text-slate-500">
            No sales, debt deposits, or stock transfers recorded for {selectedDate}.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Staff / Cashier</th>
                  <th className="py-2.5 px-4 font-semibold text-center">Receipts</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Expected Cash</th>
                  <th className="py-2.5 px-4 font-semibold text-right">POS / Card</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Transfer</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Credit</th>
                  <th className="py-2.5 px-4 font-semibold text-center">Stock Trf</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Net Sales</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Z-Report</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {report.staffRows.map((row) => (
                  <tr
                    key={row.staffUserId}
                    onClick={() => setSelectedStaffId(row.staffUserId)}
                    className={`cursor-pointer transition-colors ${
                      selectedStaffId === row.staffUserId
                        ? 'bg-emerald-50/70'
                        : 'hover:bg-slate-50'
                    }`}
                  >
                    <td className="py-2.5 px-4 font-semibold text-slate-900 whitespace-nowrap">
                      {row.staffName}
                    </td>
                    <td className="py-2.5 px-4 text-center font-mono text-slate-700">
                      {row.receiptCount}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-bold text-emerald-800 whitespace-nowrap">
                      {formatCurrency(row.expectedCash, symbol)}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-slate-700 whitespace-nowrap">
                      {formatCurrency(
                        row.posCardSales +
                          row.invoicePosPayments +
                          row.debtPosDeposits,
                        symbol
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-slate-700 whitespace-nowrap">
                      {formatCurrency(
                        row.bankTransferSales +
                          row.invoiceTransferPayments +
                          row.debtTransferDeposits,
                        symbol
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-amber-800 whitespace-nowrap">
                      {formatCurrency(row.creditSales, symbol)}
                    </td>
                    <td className="py-2.5 px-4 text-center font-mono text-[11px] whitespace-nowrap">
                      {row.transfersOutUnits > 0 || row.transfersInUnits > 0 ? (
                        <span>
                          <span className="text-rose-700 font-semibold">
                            −{row.transfersOutUnits}
                          </span>
                          {' / '}
                          <span className="text-emerald-700 font-semibold">
                            +{row.transfersInUnits}
                          </span>
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono font-bold text-slate-900 whitespace-nowrap">
                      {formatCurrency(row.netSales, symbol)}
                    </td>
                    <td className="py-2.5 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleDownloadPdf(row.staffUserId);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-600 hover:text-white text-emerald-800 border border-emerald-200 font-semibold text-[11px] transition cursor-pointer"
                          title={`Download End of Day PDF for ${row.staffName}`}
                        >
                          <Download className="w-3 h-3" />
                          <span>PDF</span>
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handlePrintReport(row.staffUserId);
                          }}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-900 hover:text-white text-slate-700 font-semibold text-[11px] transition cursor-pointer"
                        >
                          <Printer className="w-3 h-3" />
                          <span>Print</span>
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Product Transfers Reconciliation */}
      <TransferReconciliationCard
        summary={report.transferReconciliation}
        currencySymbol={symbol}
        shopName={shop.name}
        filterContextLabel={`${report.dateYmd} · ${report.staffFilterLabel}`}
      />
    </div>
  );
};
