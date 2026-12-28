import React, { useMemo, useState, useEffect } from 'react';
import {
  Search,
  ReceiptText,
  Calendar,
  RotateCcw,
  FileSpreadsheet,
  FileDown,
  Check,
  Loader2,
  User as UserIcon,
  CreditCard,
  X,
  FileText,
  Sparkles,
  TrendingUp,
  Wallet,
  AlertCircle,
  Banknote,
  Building2,
  Layers,
  Store,
} from 'lucide-react';
import {
  Business,
  DebtCustomer,
  Invoice,
  PaymentMethod,
  Product,
  ProductTransfer,
  SaleTransaction,
  Shop,
  User,
} from '../types/pos';
import { convertCommercialInvoicesToSaleTransactions } from '../utils/invoiceReporting';
import { reconcileShopTransfersForPeriod } from '../utils/transferReconciliation';
import { TransferReconciliationCard } from '../components/reports/TransferReconciliationCard';
import {
  buildSalesSummaryReportData,
  filterAndSortSalesHistory,
  formatCurrency,
  formatReportDateRangeDmy,
  getDateRangeBoundsForPreset,
  getShopSalesUsers,
  getTodayYmd,
  SalesDateRangePreset,
  SalesDateSortOrder,
} from '../utils/posCalculations';
import {
  downloadSalesSummaryPdf,
  formatPaymentMethodLabel,
} from '../utils/pdfGenerator';
import { downloadSalesHistoryExcel } from '../utils/csvGenerator';

interface SalesSummaryPageProps {
  business: Business;
  shop: Shop;
  shopSales: SaleTransaction[];
  shopInvoices?: Invoice[];
  products?: Product[];
  businessUsers?: User[];
  shopDebtCustomers?: DebtCustomer[];
  transfers?: ProductTransfer[];
  currentUser: User;
}

const DATE_PRESET_OPTIONS: {
  id: SalesDateRangePreset;
  label: string;
}[] = [
  { id: 'all', label: 'All Dates' },
  { id: 'today', label: 'Today' },
  { id: 'yesterday', label: 'Yesterday' },
  { id: 'this_week', label: 'Last 7 Days' },
  { id: 'this_month', label: 'This Month' },
  { id: 'last_30_days', label: 'Last 30 Days' },
  { id: 'last_month', label: 'Last Month' },
  { id: 'custom', label: 'Custom Range' },
];

export const SalesSummaryPage: React.FC<SalesSummaryPageProps> = ({
  business,
  shop,
  shopSales,
  shopInvoices = [],
  products = [],
  businessUsers = [],
  shopDebtCustomers = [],
  transfers = [],
  currentUser,
}) => {
  const draftStorageKey = `smartmind_sales_summary_draft_${shop.id}`;

  const savedDraft = useMemo(() => {
    if (typeof window === 'undefined') return null;
    try {
      const params = new URLSearchParams(window.location.search);
      if (params.get('reset') === '1') {
        window.sessionStorage.removeItem(draftStorageKey);
        window.localStorage.removeItem(draftStorageKey);
        return null;
      }
      const raw =
        window.sessionStorage.getItem(draftStorageKey) ??
        window.localStorage.getItem(draftStorageKey);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }, [draftStorageKey]);

  const todayYmd = useMemo(() => getTodayYmd(), []);
  const yesterdayYmd = useMemo(
    () => getDateRangeBoundsForPreset('yesterday', todayYmd).startDate,
    [todayYmd]
  );

  // Filters State: staff, date, payment method, search
  const [searchQuery, setSearchQuery] = useState<string>(
    () => savedDraft?.searchQuery ?? ''
  );
  const [staffFilter, setStaffFilter] = useState<string>(
    () => savedDraft?.staffFilter ?? 'all'
  );
  const [paymentFilter, setPaymentFilter] = useState<'all' | PaymentMethod>(
    () => savedDraft?.paymentFilter ?? 'all'
  );
  const [sourceFilter, setSourceFilter] = useState<'all' | 'pos' | 'invoice'>(
    () => savedDraft?.sourceFilter ?? 'all'
  );
  const [datePreset, setDatePreset] = useState<SalesDateRangePreset>(
    () => savedDraft?.datePreset ?? 'all'
  );
  const [startDate, setStartDate] = useState<string>(() => {
    if (savedDraft?.datePreset && savedDraft.datePreset !== 'custom') {
      return getDateRangeBoundsForPreset(savedDraft.datePreset, getTodayYmd())
        .startDate;
    }
    if (savedDraft?.datePreset === 'custom') {
      return savedDraft?.startDate ?? '';
    }
    return '';
  });
  const [endDate, setEndDate] = useState<string>(() => {
    if (savedDraft?.datePreset && savedDraft.datePreset !== 'custom') {
      return getDateRangeBoundsForPreset(savedDraft.datePreset, getTodayYmd())
        .endDate;
    }
    if (savedDraft?.datePreset === 'custom') {
      return savedDraft?.endDate ?? '';
    }
    return '';
  });
  const [sortOrder, setSortOrder] = useState<SalesDateSortOrder>(
    () => savedDraft?.sortOrder ?? 'date_desc'
  );

  const transferReconciliation = useMemo(
    () =>
      reconcileShopTransfersForPeriod({
        transfers,
        shopId: shop.id,
        businessId: business.id,
        startDate,
        endDate,
        userId: staffFilter,
      }),
    [transfers, shop.id, business.id, startDate, endDate, staffFilter]
  );

  // Report Generation Modal State
  const [reportModalOpen, setReportModalOpen] = useState<boolean>(false);
  const [selectedFormat, setSelectedFormat] = useState<'pdf' | 'csv'>('pdf');
  const [isGeneratingReport, setIsGeneratingReport] = useState<boolean>(false);
  const [reportSuccess, setReportSuccess] = useState<boolean>(false);

  // Quick 1-click download states
  const [isDownloadingPdf, setIsDownloadingPdf] = useState<boolean>(false);
  const [pdfSuccess, setPdfSuccess] = useState<boolean>(false);
  const [isDownloadingCsv, setIsDownloadingCsv] = useState<boolean>(false);
  const [csvSuccess, setCsvSuccess] = useState<boolean>(false);

  useEffect(() => {
    try {
      const serialized = JSON.stringify({
        searchQuery,
        staffFilter,
        paymentFilter,
        sourceFilter,
        datePreset,
        startDate,
        endDate,
        sortOrder,
      });
      window.sessionStorage.setItem(draftStorageKey, serialized);
      window.localStorage.setItem(draftStorageKey, serialized);
    } catch {
      // Ignore storage errors
    }
  }, [
    draftStorageKey,
    searchQuery,
    staffFilter,
    paymentFilter,
    sourceFilter,
    datePreset,
    startDate,
    endDate,
    sortOrder,
  ]);

  const symbol = business.currencySymbol;

  const invoiceTransactions = useMemo(
    () => convertCommercialInvoicesToSaleTransactions(shopInvoices, shop.code),
    [shopInvoices, shop.code]
  );

  const allTransactions = useMemo(
    () => [...shopSales, ...invoiceTransactions],
    [shopSales, invoiceTransactions]
  );

  const sourceScopedTransactions = useMemo(() => {
    if (sourceFilter === 'pos') return shopSales;
    if (sourceFilter === 'invoice') return invoiceTransactions;
    return allTransactions;
  }, [sourceFilter, shopSales, invoiceTransactions, allTransactions]);

  // Available staff in this shop
  const shopUsers = useMemo(
    () => getShopSalesUsers(allTransactions, businessUsers, shop.id, business.id),
    [allTransactions, businessUsers, shop.id, business.id]
  );

  const selectedStaffObj = useMemo(
    () =>
      staffFilter === 'all'
        ? null
        : shopUsers.find((u) => u.id === staffFilter) ?? null,
    [staffFilter, shopUsers]
  );

  // Filtered sales (POS receipts + reportable commercial invoices)
  const filteredSales = useMemo(
    () =>
      filterAndSortSalesHistory(sourceScopedTransactions, {
        searchQuery,
        userId: staffFilter,
        paymentFilter,
        statusFilter: 'all',
        startDate,
        endDate,
        sortOrder,
      }),
    [
      sourceScopedTransactions,
      searchQuery,
      staffFilter,
      paymentFilter,
      startDate,
      endDate,
      sortOrder,
    ]
  );

  const sourceBreakdown = useMemo(() => {
    let posTotal = 0;
    let invTotal = 0;
    for (const s of filteredSales) {
      if (s.sourceType === 'invoice') {
        invTotal += s.totalAmount;
      } else {
        posTotal += s.totalAmount;
      }
    }
    return {
      posTotal: Math.round(posTotal * 100) / 100,
      invTotal: Math.round(invTotal * 100) / 100,
    };
  }, [filteredSales]);

  // Total outstanding credit in shop debt book (used when no specific credit sales in filtered subset)
  const shopOutstandingDebtTotal = useMemo(() => {
    if (staffFilter !== 'all' || (paymentFilter !== 'all' && paymentFilter !== 'credit')) {
      return 0;
    }
    return (
      Math.round(
        shopDebtCustomers
          .filter((c) => c.balanceRemaining > 0)
          .reduce((sum, c) => sum + c.balanceRemaining, 0) * 100
      ) / 100
    );
  }, [shopDebtCustomers, staffFilter, paymentFilter]);

  // Build non-itemized Sales Summary Report data matching the reference Sales Report sample
  const reportData = useMemo(
    () =>
      buildSalesSummaryReportData(filteredSales, {
        outstandingCreditFallback: shopOutstandingDebtTotal,
      }),
    [filteredSales, shopOutstandingDebtTotal]
  );

  // Build lookup map for product units
  const productUnitMap = useMemo(() => {
    const map = new Map<string, string>();
    products.forEach((p) => {
      if (p.unit) map.set(p.id, p.unit);
    });
    return map;
  }, [products]);

  // Map sales transactions to 1 row per sale / receipt, matching PDF format exactly
  const saleRows = useMemo(() => {
    return filteredSales.map((sale, idx) => {
      const saleQuantity =
        sale.items && sale.items.length > 0
          ? sale.items.reduce((sum, item) => sum + item.quantity, 0)
          : 1;

      const itemsSummary =
        sale.items && sale.items.length > 0
          ? sale.items
              .map((item) =>
                item.quantity > 1
                  ? `${item.productName} (x${item.quantity})`
                  : item.productName
              )
              .join(', ')
          : 'General Sale';

      const distinctUnits =
        sale.items && sale.items.length > 0
          ? Array.from(
              new Set(
                sale.items.map(
                  (item) =>
                    item.unit || productUnitMap.get(item.productId) || 'Unit'
                )
              )
            )
          : ['Unit'];

      const unitDisplay =
        distinctUnits.length === 1
          ? distinctUnits[0]
          : distinctUnits.length > 1
          ? 'Mixed'
          : 'Unit';

      return {
        id: sale.id,
        index: idx + 1,
        dateTime: sale.createdAt,
        productName: itemsSummary,
        unit: unitDisplay,
        quantity: saleQuantity,
        amount: sale.totalAmount,
        paymentMethod: formatPaymentMethodLabel(sale.paymentMethod),
        staffName: sale.cashierName || 'Staff',
        receiptNumber: sale.receiptNumber,
        sourceType: (sale.sourceType ?? 'pos') as 'pos' | 'invoice',
        invoiceStatus: sale.invoiceStatus,
      };
    });
  }, [filteredSales, productUnitMap]);

  const totalQuantitySold = useMemo(
    () => saleRows.reduce((sum, r) => sum + r.quantity, 0),
    [saleRows]
  );

  const distinctStaffCount = useMemo(
    () => new Set(saleRows.map((r) => r.staffName)).size,
    [saleRows]
  );

  // Formatted DD-MMM-YYYY - DD-MMM-YYYY date range label matching the sample PDF (e.g. "23-Oct-2026 - 23-Oct-2026")
  const reportDateRangeDmy = useMemo(
    () => formatReportDateRangeDmy(filteredSales, startDate, endDate, todayYmd),
    [filteredSales, startDate, endDate, todayYmd]
  );

  const handleSelectPreset = (preset: SalesDateRangePreset) => {
    setDatePreset(preset);
    if (preset === 'custom') return;
    const bounds = getDateRangeBoundsForPreset(preset, todayYmd);
    setStartDate(bounds.startDate);
    setEndDate(bounds.endDate);
  };

  const handleSelectSingleDay = (dayYmd: string) => {
    if (!dayYmd) {
      handleSelectPreset('all');
      return;
    }
    setStartDate(dayYmd);
    setEndDate(dayYmd);
    if (dayYmd === todayYmd) {
      setDatePreset('today');
    } else if (dayYmd === yesterdayYmd) {
      setDatePreset('yesterday');
    } else {
      setDatePreset('custom');
    }
  };

  const handleStartDateChange = (val: string) => {
    setStartDate(val);
    setDatePreset(val || endDate ? 'custom' : 'all');
  };

  const handleEndDateChange = (val: string) => {
    setEndDate(val);
    setDatePreset(startDate || val ? 'custom' : 'all');
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setStaffFilter('all');
    setPaymentFilter('all');
    setSourceFilter('all');
    setDatePreset('all');
    setStartDate('');
    setEndDate('');
    setSortOrder('date_desc');
  };

  const hasActiveFilters =
    Boolean(searchQuery.trim()) ||
    staffFilter !== 'all' ||
    paymentFilter !== 'all' ||
    sourceFilter !== 'all' ||
    Boolean(startDate) ||
    Boolean(endDate) ||
    datePreset !== 'all' ||
    sortOrder !== 'date_desc';

  const selectedSingleDayValue =
    startDate && endDate && startDate === endDate ? startDate : '';

  const activeRangeSummary = useMemo(() => {
    if (!startDate && !endDate) return reportDateRangeDmy;
    if (startDate && endDate) {
      if (startDate === endDate) {
        if (startDate === todayYmd) return `Today (${reportDateRangeDmy})`;
        if (startDate === yesterdayYmd) return `Yesterday (${reportDateRangeDmy})`;
        return reportDateRangeDmy;
      }
      return reportDateRangeDmy;
    }
    return reportDateRangeDmy;
  }, [startDate, endDate, todayYmd, yesterdayYmd, reportDateRangeDmy]);

  const activeFilterSummaryLabel = useMemo(() => {
    const parts = [reportDateRangeDmy];
    if (selectedStaffObj) {
      parts.push(`Staff: ${selectedStaffObj.fullName}`);
    }
    if (paymentFilter !== 'all') {
      parts.push(`Payment: ${formatPaymentMethodLabel(paymentFilter)}`);
    }
    return parts.join(' · ');
  }, [reportDateRangeDmy, selectedStaffObj, paymentFilter]);

  // Export handlers (Sales Summary matching exact 8-column format)
  const handleDownloadCsv = () => {
    if (isDownloadingCsv) return;
    setIsDownloadingCsv(true);
    try {
      downloadSalesHistoryExcel({
        sales: filteredSales,
        business,
        shop,
        products,
        dateRangeLabel: reportDateRangeDmy,
        symbol,
        reportType: 'itemized',
        outstandingCreditFallback: shopOutstandingDebtTotal,
      });
      setCsvSuccess(true);
      setTimeout(() => setCsvSuccess(false), 3000);
    } catch (err) {
      console.error('Failed to generate sales summary CSV:', err);
    } finally {
      setIsDownloadingCsv(false);
    }
  };

  const handleDownloadPdf = async () => {
    if (isDownloadingPdf) return;
    setIsDownloadingPdf(true);
    try {
      await downloadSalesSummaryPdf({
        sales: filteredSales,
        business,
        shop,
        products,
        dateRangeLabel: reportDateRangeDmy,
        symbol,
        generatedBy: currentUser.fullName,
        reportType: 'staff_summary',
        outstandingCreditFallback: shopOutstandingDebtTotal,
        elementId: 'sales-summary-report-sheet',
      });
      setPdfSuccess(true);
      setTimeout(() => setPdfSuccess(false), 3000);
    } catch (err) {
      console.error('Failed to generate sales summary PDF:', err);
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const handleExecuteModalReport = async () => {
    if (isGeneratingReport) return;
    setIsGeneratingReport(true);
    try {
      if (selectedFormat === 'pdf') {
        await downloadSalesSummaryPdf({
          sales: filteredSales,
          business,
          shop,
          products,
          dateRangeLabel: reportDateRangeDmy,
          symbol,
          generatedBy: currentUser.fullName,
          reportType: 'staff_summary',
          outstandingCreditFallback: shopOutstandingDebtTotal,
          elementId: 'sales-summary-report-sheet',
        });
      } else {
        downloadSalesHistoryExcel({
          sales: filteredSales,
          business,
          shop,
          products,
          dateRangeLabel: reportDateRangeDmy,
          symbol,
          reportType: 'itemized',
          outstandingCreditFallback: shopOutstandingDebtTotal,
        });
      }
      setReportSuccess(true);
      setTimeout(() => {
        setReportSuccess(false);
        setReportModalOpen(false);
      }, 1000);
    } catch (err) {
      console.error('Failed to generate report:', err);
    } finally {
      setIsGeneratingReport(false);
    }
  };

  return (
    <div className="p-4 sm:p-6 max-w-7xl mx-auto space-y-5">
      {/* Top Banner & Generate Report CTA */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4 shadow-2xs">
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-800 border border-emerald-200">
              Sales Summary · Total Sales Report
            </span>
            <span className="text-xs font-mono text-slate-500">
              {shop.code} · {shop.name}
            </span>
          </div>
          <h1 className="text-lg sm:text-xl font-display font-bold text-slate-900">
            Total Sales Summary (No Itemized Lines)
          </h1>
          <p className="text-xs text-slate-500">
            Filter total sales by staff, date, and payment method, then generate your summary report in PDF or CSV format.
          </p>
        </div>

        {/* Action Buttons: Primary "Generate Report" modal + Quick 1-click PDF / CSV */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              setReportSuccess(false);
              setReportModalOpen(true);
            }}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white shadow-sm transition-all cursor-pointer"
          >
            <Sparkles className="w-4 h-4 text-emerald-100" />
            <span>Generate Report (PDF / CSV)</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadPdf}
            disabled={isDownloadingPdf}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
              pdfSuccess
                ? 'bg-emerald-700 text-white border-emerald-700'
                : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'
            }`}
            title="Quick download Sales Report as PDF"
          >
            {isDownloadingPdf ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-600" />
            ) : pdfSuccess ? (
              <Check className="w-3.5 h-3.5 text-white" />
            ) : (
              <FileDown className="w-3.5 h-3.5 text-emerald-600" />
            )}
            <span>{pdfSuccess ? 'PDF Saved' : 'PDF'}</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadCsv}
            disabled={isDownloadingCsv}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
              csvSuccess
                ? 'bg-emerald-700 text-white border-emerald-700'
                : 'bg-white hover:bg-slate-50 text-slate-700 border-slate-200'
            }`}
            title="Quick download Sales Report as CSV"
          >
            {isDownloadingCsv ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-emerald-600" />
            ) : csvSuccess ? (
              <Check className="w-3.5 h-3.5 text-white" />
            ) : (
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600" />
            )}
            <span>{csvSuccess ? 'CSV Saved' : 'CSV'}</span>
          </button>
        </div>
      </div>

      {/* Filter Bar: Staff, Payment Method, Date Presets, Single Day & Date Range */}
      <section
        aria-label="Sales Summary Filters"
        className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4 shadow-2xs"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-3 items-end">
          {/* 1. Staff Filter */}
          <div className="lg:col-span-4">
            <label
              htmlFor="summary-staff-filter"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Filter by Staff / Cashier
            </label>
            <div className="relative">
              <UserIcon className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                id="summary-staff-filter"
                value={staffFilter}
                onChange={(e) => setStaffFilter(e.target.value)}
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                <option value="all">All Staff Members ({shopUsers.length})</option>
                {shopUsers.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.fullName}
                    {u.roleLabel ? ` (${u.roleLabel})` : ''}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* 2. Payment Method Filter */}
          <div className="lg:col-span-4">
            <label
              htmlFor="summary-payment-filter"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Filter by Payment Method
            </label>
            <div className="relative">
              <CreditCard className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                id="summary-payment-filter"
                value={paymentFilter}
                onChange={(e) =>
                  setPaymentFilter(e.target.value as 'all' | PaymentMethod)
                }
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-medium text-slate-800 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              >
                <option value="all">All Payment Methods</option>
                <option value="bank_transfer">Transfer (Bank Transfer)</option>
                <option value="pos_card">Pos (POS Card)</option>
                <option value="cash">Cash</option>
                <option value="credit">Credit (Debt Book)</option>
                <option value="split_payment">Split Payment</option>
              </select>
            </div>
          </div>

          {/* 3. Search Staff Name */}
          <div className="lg:col-span-4">
            <label
              htmlFor="summary-search"
              className="block text-xs font-semibold text-slate-700 mb-1.5"
            >
              Search Staff or Receipt
            </label>
            <div className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="summary-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by staff, receipt, or customer..."
                className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>
        </div>

        {/* Source Filter Pill Switcher */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="font-semibold text-slate-600">Source:</span>
          {(
            [
              { id: 'all', label: 'All (POS + Invoices)' },
              { id: 'pos', label: 'POS Only' },
              { id: 'invoice', label: 'Invoices Only' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setSourceFilter(opt.id)}
              className={`px-2.5 py-1 rounded-full border font-semibold transition-colors cursor-pointer ${
                sourceFilter === opt.id
                  ? 'bg-slate-900 text-white border-slate-900'
                  : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        {/* Date Presets & Custom Date Pickers */}
        <div className="pt-3 border-t border-slate-100 flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <Calendar className="w-3.5 h-3.5 text-emerald-700" />
              <span className="text-xs font-semibold text-slate-700">
                Filter by Date Period:
              </span>
              <span className="text-xs font-mono font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                {activeRangeSummary}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {DATE_PRESET_OPTIONS.map((preset) => {
                const isActive = datePreset === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectPreset(preset.id)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                      isActive
                        ? 'bg-emerald-600 text-white shadow-2xs'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Single Day Picker & Custom Range Pickers */}
          <div className="flex flex-wrap items-end gap-2.5">
            <div>
              <label
                htmlFor="summary-single-day"
                className="block text-[11px] font-medium text-slate-500 mb-1"
              >
                Particular Day
              </label>
              <input
                id="summary-single-day"
                type="date"
                value={selectedSingleDayValue}
                onChange={(e) => handleSelectSingleDay(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-mono text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label
                htmlFor="summary-start-date"
                className="block text-[11px] font-medium text-slate-500 mb-1"
              >
                From Date
              </label>
              <input
                id="summary-start-date"
                type="date"
                value={startDate}
                onChange={(e) => handleStartDateChange(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-mono text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div>
              <label
                htmlFor="summary-end-date"
                className="block text-[11px] font-medium text-slate-500 mb-1"
              >
                To Date
              </label>
              <input
                id="summary-end-date"
                type="date"
                value={endDate}
                onChange={(e) => handleEndDateChange(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-mono text-slate-800 bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* REDESIGNED EXECUTIVE SALES SUMMARY REPORT */}
      <section
        id="sales-summary-report-sheet"
        aria-label="Sales Summary Report Document"
        className="bg-white rounded-2xl border border-slate-200/90 shadow-xs p-4 sm:p-7 space-y-6 text-slate-900"
      >
        {/* 1. Clean Executive Header Strip */}
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-5 border-b border-slate-100">
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-xl sm:text-2xl font-display font-extrabold tracking-tight text-slate-900">
                Sales Summary
              </h2>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                <Store className="w-3 h-3" />
                <span>
                  {shop.name} · {shop.code}
                </span>
              </span>
            </div>
            <p className="text-xs text-slate-500">
              {business.legalName || business.name}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 font-mono font-semibold text-slate-700">
              <Calendar className="w-3.5 h-3.5 text-slate-500" />
              <span>{reportDateRangeDmy}</span>
            </span>
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 font-semibold text-slate-700">
              <ReceiptText className="w-3.5 h-3.5 text-slate-500" />
              <span className="font-mono tabular-nums">{saleRows.length}</span>
              <span className="text-slate-500 font-medium">
                receipt{saleRows.length === 1 ? '' : 's'}
              </span>
              <span className="text-slate-300">·</span>
              <span className="font-mono tabular-nums">
                {totalQuantitySold.toLocaleString('en-US')}
              </span>
              <span className="text-slate-500 font-medium">
                unit{totalQuantitySold === 1 ? '' : 's'}
              </span>
            </span>
          </div>
        </div>

        {/* 2. 4 Executive KPI Cards */}
        {(() => {
          const collectedPayments =
            Math.round(
              (reportData.transferTotal +
                reportData.posTotal +
                reportData.cashTotal +
                reportData.splitTotal) *
                100
            ) / 100;

          const breakdownTotal =
            reportData.transferTotal +
            reportData.posTotal +
            reportData.cashTotal +
            reportData.splitTotal +
            reportData.creditSalesTotal;

          const paymentRows: {
            key: string;
            label: string;
            amount: number;
            barColor: string;
            iconBg: string;
            icon: React.ReactNode;
          }[] = [
            {
              key: 'transfer',
              label: 'Bank Transfer',
              amount: reportData.transferTotal,
              barColor: 'bg-sky-500',
              iconBg: 'bg-sky-50 text-sky-700 border-sky-100',
              icon: <Building2 className="w-3.5 h-3.5" />,
            },
            {
              key: 'pos',
              label: 'POS Card',
              amount: reportData.posTotal,
              barColor: 'bg-violet-500',
              iconBg: 'bg-violet-50 text-violet-700 border-violet-100',
              icon: <CreditCard className="w-3.5 h-3.5" />,
            },
            {
              key: 'cash',
              label: 'Cash',
              amount: reportData.cashTotal,
              barColor: 'bg-emerald-500',
              iconBg: 'bg-emerald-50 text-emerald-700 border-emerald-100',
              icon: <Banknote className="w-3.5 h-3.5" />,
            },
          ];

          if (reportData.splitTotal > 0) {
            paymentRows.push({
              key: 'split',
              label: 'Split Payment',
              amount: reportData.splitTotal,
              barColor: 'bg-indigo-500',
              iconBg: 'bg-indigo-50 text-indigo-700 border-indigo-100',
              icon: <Layers className="w-3.5 h-3.5" />,
            });
          }

          if (reportData.creditSalesTotal > 0) {
            paymentRows.push({
              key: 'credit',
              label: 'Credit (Debt Book)',
              amount: reportData.creditSalesTotal,
              barColor: 'bg-rose-500',
              iconBg: 'bg-rose-50 text-rose-700 border-rose-100',
              icon: <AlertCircle className="w-3.5 h-3.5" />,
            });
          }

          const getPaymentPillClass = (pmLabel: string) => {
            const lower = pmLabel.toLowerCase();
            if (lower.includes('transfer')) {
              return 'bg-sky-50 text-sky-700 border-sky-200';
            }
            if (lower.includes('pos') || lower.includes('card')) {
              return 'bg-violet-50 text-violet-700 border-violet-200';
            }
            if (lower.includes('cash')) {
              return 'bg-emerald-50 text-emerald-700 border-emerald-200';
            }
            if (lower.includes('split')) {
              return 'bg-indigo-50 text-indigo-700 border-indigo-200';
            }
            if (lower.includes('credit')) {
              return 'bg-rose-50 text-rose-700 border-rose-200';
            }
            return 'bg-slate-100 text-slate-700 border-slate-200';
          };

          return (
            <>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {/* Total Sales */}
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 sm:p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                      Total Sales
                    </span>
                    <span className="w-7 h-7 rounded-lg bg-slate-900 text-white flex items-center justify-center shrink-0">
                      <TrendingUp className="w-3.5 h-3.5" />
                    </span>
                  </div>
                  <p className="font-mono tabular-nums font-extrabold text-base sm:text-lg text-slate-900 truncate">
                    {formatCurrency(reportData.totalSales, symbol)}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    {sourceBreakdown.invTotal > 0
                      ? `POS: ${formatCurrency(sourceBreakdown.posTotal, symbol)} · Inv: ${formatCurrency(sourceBreakdown.invTotal, symbol)}`
                      : `${saleRows.length} receipt${saleRows.length === 1 ? '' : 's'} · ${distinctStaffCount} staff`}
                  </p>
                </div>

                {/* Collected Payments */}
                <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-3.5 sm:p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-emerald-800">
                      Collected Payments
                    </span>
                    <span className="w-7 h-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0">
                      <Wallet className="w-3.5 h-3.5" />
                    </span>
                  </div>
                  <p className="font-mono tabular-nums font-extrabold text-base sm:text-lg text-emerald-900 truncate">
                    {formatCurrency(collectedPayments, symbol)}
                  </p>
                  <p className="text-[11px] text-emerald-700/90">
                    Transfer, POS &amp; Cash
                  </p>
                </div>

                {/* Outstanding Credit */}
                <div className="rounded-xl border border-rose-200/80 bg-rose-50/40 p-3.5 sm:p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-rose-800">
                      Outstanding Credit
                    </span>
                    <span className="w-7 h-7 rounded-lg bg-rose-600 text-white flex items-center justify-center shrink-0">
                      <AlertCircle className="w-3.5 h-3.5" />
                    </span>
                  </div>
                  <p className="font-mono tabular-nums font-extrabold text-base sm:text-lg text-rose-700 truncate">
                    {formatCurrency(reportData.outstandingCredit, symbol)}
                  </p>
                  <p className="text-[11px] text-rose-700/80">
                    Debt book receivable
                  </p>
                </div>

                {/* VAT & Refunds */}
                <div className="rounded-xl border border-sky-200/80 bg-sky-50/40 p-3.5 sm:p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wide text-sky-800">
                      VAT &amp; Refunds
                    </span>
                    <span className="w-7 h-7 rounded-lg bg-sky-600 text-white flex items-center justify-center shrink-0">
                      <ReceiptText className="w-3.5 h-3.5" />
                    </span>
                  </div>
                  <p className="font-mono tabular-nums font-extrabold text-base sm:text-lg text-sky-900 truncate">
                    {formatCurrency(reportData.vatCollected, symbol)}
                  </p>
                  <p className="text-[11px] text-amber-700 font-medium font-mono tabular-nums">
                    Refunds: {formatCurrency(reportData.totalRefunds, symbol)}
                  </p>
                </div>
              </div>

              {/* 3. Payment Method Breakdown Card */}
              <div className="rounded-xl border border-slate-200 bg-slate-50/40 p-4 sm:p-5 space-y-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900">
                      Payment Method Breakdown
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      Share of recorded sales value across payment channels
                    </p>
                  </div>
                  <span className="font-mono tabular-nums text-xs font-bold text-slate-700 bg-white border border-slate-200 rounded-lg px-2.5 py-1">
                    {formatCurrency(breakdownTotal, symbol)}
                  </span>
                </div>

                <div className="space-y-3">
                  {paymentRows.map((pm) => {
                    const pct =
                      breakdownTotal > 0
                        ? Math.round((pm.amount / breakdownTotal) * 1000) / 10
                        : 0;
                    const barWidth =
                      breakdownTotal > 0
                        ? Math.min(100, Math.max(pm.amount > 0 ? 2 : 0, pct))
                        : 0;
                    return (
                      <div key={pm.key} className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              className={`w-6 h-6 rounded-md border flex items-center justify-center shrink-0 ${pm.iconBg}`}
                            >
                              {pm.icon}
                            </span>
                            <span className="font-semibold text-slate-800 truncate">
                              {pm.label}
                            </span>
                          </div>
                          <div className="flex items-center gap-2.5 shrink-0">
                            <span className="font-mono tabular-nums font-bold text-slate-900">
                              {formatCurrency(pm.amount, symbol)}
                            </span>
                            <span className="font-mono tabular-nums text-[11px] font-semibold text-slate-500 w-12 text-right">
                              {pct.toFixed(1)}%
                            </span>
                          </div>
                        </div>
                        <div className="h-2 w-full rounded-full bg-slate-200/80 overflow-hidden">
                          <div
                            className={`h-full rounded-full transition-all duration-300 ${pm.barColor}`}
                            style={{ width: `${barWidth}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 4. Modern Transactions Summary Table (Desktop) & Cards (Mobile) */}
              <div className="rounded-xl border border-slate-200 overflow-hidden">
                <div className="px-4 py-3 bg-slate-50/70 border-b border-slate-200 flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-slate-900">
                    Transactions Summary
                  </h3>
                  <span className="text-[11px] font-semibold text-slate-500">
                    {saleRows.length} receipt{saleRows.length === 1 ? '' : 's'}
                  </span>
                </div>

                {saleRows.length === 0 ? (
                  <div className="py-12 px-4 text-center space-y-1.5 bg-white">
                    <p className="text-sm font-semibold text-slate-700">
                      No sales records found
                    </p>
                    <p className="text-xs text-slate-500">
                      Try adjusting your filters ({activeFilterSummaryLabel}).
                    </p>
                  </div>
                ) : (
                  <>
                    {/* Mobile Card List (< sm) */}
                    <div className="sm:hidden divide-y divide-slate-100 bg-white">
                      {saleRows.map((row, idx) => (
                        <div
                          key={row.id || idx}
                          className="p-3.5 space-y-2 hover:bg-slate-50/60 transition-colors"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <p className="text-xs font-bold text-slate-900 line-clamp-2">
                                  {row.productName}
                                </p>
                                <span
                                  className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold border shrink-0 ${
                                    row.sourceType === 'invoice'
                                      ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                      : 'bg-slate-100 text-slate-600 border-slate-200'
                                  }`}
                                >
                                  {row.sourceType === 'invoice' ? 'Invoice' : 'POS'}
                                </span>
                              </div>
                              <p className="text-[11px] font-mono text-slate-500 mt-0.5">
                                #{row.index} · {row.dateTime}
                              </p>
                            </div>
                            <span className="font-mono tabular-nums font-bold text-sm text-slate-900 shrink-0">
                              {formatCurrency(row.amount, symbol)}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                            <div className="flex items-center gap-1.5 text-slate-600">
                              <span className="font-mono font-semibold text-slate-800">
                                {row.quantity.toLocaleString('en-US')} {row.unit}
                              </span>
                              <span className="text-slate-300">·</span>
                              <span className="font-medium">{row.staffName}</span>
                            </div>
                            <span
                              className={`inline-flex items-center px-2 py-0.5 rounded-full border font-semibold ${getPaymentPillClass(
                                row.paymentMethod
                              )}`}
                            >
                              {row.paymentMethod}
                            </span>
                          </div>
                        </div>
                      ))}
                      {/* Mobile Total Strip */}
                      <div className="p-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between text-xs font-bold text-slate-900">
                        <span>
                          Total ({totalQuantitySold.toLocaleString('en-US')} units · {saleRows.length} receipt{saleRows.length === 1 ? '' : 's'})
                        </span>
                        <span className="font-mono tabular-nums text-emerald-700">
                          {formatCurrency(reportData.totalSales, symbol)}
                        </span>
                      </div>
                    </div>

                    {/* Desktop & Tablet Table (>= sm) */}
                    <div className="hidden sm:block overflow-x-auto bg-white">
                      <table className="w-full text-left border-collapse text-xs sm:text-sm min-w-[720px]">
                        <thead>
                          <tr className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500 font-semibold">
                            <th className="py-3 px-3 text-center w-12">#</th>
                            <th className="py-3 px-3">Date &amp; Time</th>
                            <th className="py-3 px-3">Items Sold</th>
                            <th className="py-3 px-3">Unit</th>
                            <th className="py-3 px-3 text-right">Qty</th>
                            <th className="py-3 px-3 text-right">Amount</th>
                            <th className="py-3 px-3 text-center">Payment</th>
                            <th className="py-3 px-3">Staff</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {saleRows.map((row, idx) => (
                            <tr
                              key={row.id || idx}
                              className="hover:bg-emerald-50/40 transition-colors"
                            >
                              <td className="py-3 px-3 text-center font-mono text-slate-500">
                                {row.index}
                              </td>
                              <td className="py-3 px-3 text-slate-600 font-mono text-xs whitespace-nowrap">
                                {row.dateTime}
                              </td>
                              <td className="py-3 px-3 text-slate-900 font-medium">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span>{row.productName}</span>
                                  <span
                                    className={`inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold border shrink-0 ${
                                      row.sourceType === 'invoice'
                                        ? 'bg-indigo-50 text-indigo-700 border-indigo-200'
                                        : 'bg-slate-100 text-slate-600 border-slate-200'
                                    }`}
                                  >
                                    {row.sourceType === 'invoice' ? 'Invoice' : 'POS'}
                                  </span>
                                </div>
                              </td>
                              <td className="py-3 px-3 text-slate-600 font-mono text-xs">
                                {row.unit}
                              </td>
                              <td className="py-3 px-3 text-right font-mono tabular-nums text-slate-800">
                                {row.quantity.toLocaleString('en-US')}
                              </td>
                              <td className="py-3 px-3 text-right font-mono tabular-nums font-bold text-slate-900 whitespace-nowrap">
                                {formatCurrency(row.amount, symbol)}
                              </td>
                              <td className="py-3 px-3 text-center whitespace-nowrap">
                                <span
                                  className={`inline-flex items-center px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${getPaymentPillClass(
                                    row.paymentMethod
                                  )}`}
                                >
                                  {row.paymentMethod}
                                </span>
                              </td>
                              <td className="py-3 px-3 font-medium text-slate-800 whitespace-nowrap">
                                {row.staffName}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot>
                          <tr className="border-t-2 border-slate-200 bg-slate-50/90 font-bold text-slate-900">
                            <td className="py-3 px-3 text-center text-xs uppercase tracking-wide text-slate-500">
                              Total
                            </td>
                            <td className="py-3 px-3 font-mono text-slate-400">--</td>
                            <td className="py-3 px-3 text-xs text-slate-600">
                              {saleRows.length} receipt{saleRows.length === 1 ? '' : 's'}
                            </td>
                            <td className="py-3 px-3 font-mono text-slate-400">--</td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums">
                              {totalQuantitySold.toLocaleString('en-US')}
                            </td>
                            <td className="py-3 px-3 text-right font-mono tabular-nums text-emerald-700 whitespace-nowrap">
                              {formatCurrency(reportData.totalSales, symbol)}
                            </td>
                            <td className="py-3 px-3 text-center text-xs text-slate-500">
                              --
                            </td>
                            <td className="py-3 px-3 text-xs text-slate-600 whitespace-nowrap">
                              {distinctStaffCount} staff
                            </td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </>
                )}
              </div>
            </>
          );
        })()}

        {/* 5. Product Transfers Reconciliation (Stock Movement — Excluded from Cash/Sales Revenue) */}
        <div className="pt-2">
          <TransferReconciliationCard
            summary={transferReconciliation}
            currencySymbol={symbol}
            shopName={shop.name}
            filterContextLabel={
              staffFilter !== 'all' ? 'Filtered by selected staff & period' : undefined
            }
          />
        </div>

        {/* 6. Subtle Report Footer */}
        <div className="pt-4 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
          <span>Powered By SmartMind POS</span>
          <span>{reportDateRangeDmy}</span>
          <span>www.smartmindpos.ng</span>
        </div>
      </section>

      {/* GENERATE REPORT MODAL WITH EXPLICIT PDF / CSV SELECTION */}
      {reportModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-lg overflow-hidden flex flex-col">
            {/* Modal Header */}
            <div className="p-4 sm:p-5 border-b border-slate-100 flex items-center justify-between bg-slate-50/50">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-emerald-600 flex items-center justify-center text-white font-bold">
                  <FileText className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display font-bold text-base text-slate-900">
                    Generate Sales Summary Report
                  </h3>
                  <p className="text-xs text-slate-500">
                    Total sales summary by staff and payment method without listing items
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setReportModalOpen(false)}
                aria-label="Close modal"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-5 space-y-4 text-xs">
              {/* Summary of Report Scope */}
              <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-2">
                <p className="font-semibold text-slate-700">Report Parameters:</p>
                <div className="grid grid-cols-2 gap-2 text-[11px] text-slate-600">
                  <div>
                    <span className="text-slate-400">Shop:</span>{' '}
                    <strong className="text-slate-800">{shop.name}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400">Period:</span>{' '}
                    <strong className="text-slate-800 font-mono">{reportDateRangeDmy}</strong>
                  </div>
                  <div>
                    <span className="text-slate-400">Staff Filter:</span>{' '}
                    <strong className="text-slate-800">
                      {selectedStaffObj ? selectedStaffObj.fullName : 'All Staff'}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-400">Payment:</span>{' '}
                    <strong className="text-slate-800">
                      {paymentFilter === 'all'
                        ? 'All Methods'
                        : formatPaymentMethodLabel(paymentFilter)}
                    </strong>
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-200 flex items-center justify-between font-mono">
                  <span className="text-slate-600">
                    Staff Rows: <strong>{reportData.staffRows.length}</strong> ({reportData.totalQuantity} units)
                  </span>
                  <span className="text-emerald-700 font-bold text-sm">
                    Total Sales: {formatCurrency(reportData.totalSales, symbol)}
                  </span>
                </div>
              </div>

              {/* Format Selection (PDF vs CSV) */}
              <div>
                <label className="block font-semibold text-slate-800 mb-2">
                  Select File Format:
                </label>
                <div className="grid grid-cols-2 gap-3">
                  {/* PDF Option */}
                  <label
                    onClick={() => setSelectedFormat('pdf')}
                    className={`p-3.5 rounded-xl border-2 flex flex-col justify-between cursor-pointer transition-all ${
                      selectedFormat === 'pdf'
                        ? 'border-emerald-600 bg-emerald-50/50 shadow-xs'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <FileDown
                        className={`w-5 h-5 ${
                          selectedFormat === 'pdf'
                            ? 'text-emerald-700'
                            : 'text-slate-500'
                        }`}
                      />
                      <input
                        type="radio"
                        name="report-file-format"
                        value="pdf"
                        checked={selectedFormat === 'pdf'}
                        onChange={() => setSelectedFormat('pdf')}
                        className="text-emerald-600 focus:ring-emerald-600"
                      />
                    </div>
                    <div className="mt-2.5">
                      <p className="font-bold text-slate-900 text-xs">
                        PDF Document (.pdf)
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5 leading-tight">
                        Official Sales Report PDF with Payment Method Breakdown and Staff Totals
                      </p>
                    </div>
                  </label>

                  {/* CSV Option */}
                  <label
                    onClick={() => setSelectedFormat('csv')}
                    className={`p-3.5 rounded-xl border-2 flex flex-col justify-between cursor-pointer transition-all ${
                      selectedFormat === 'csv'
                        ? 'border-emerald-600 bg-emerald-50/50 shadow-xs'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <FileSpreadsheet
                        className={`w-5 h-5 ${
                          selectedFormat === 'csv'
                            ? 'text-emerald-700'
                            : 'text-slate-500'
                        }`}
                      />
                      <input
                        type="radio"
                        name="report-file-format"
                        value="csv"
                        checked={selectedFormat === 'csv'}
                        onChange={() => setSelectedFormat('csv')}
                        className="text-emerald-600 focus:ring-emerald-600"
                      />
                    </div>
                    <div className="mt-2.5">
                      <p className="font-bold text-slate-900 text-xs">
                        CSV Spreadsheet (.csv)
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5 leading-tight">
                        Excel-ready summary spreadsheet with Payment Breakdown and Staff Totals
                      </p>
                    </div>
                  </label>
                </div>
              </div>
            </div>

            {/* Modal Footer */}
            <div className="p-4 sm:px-5 border-t border-slate-100 flex items-center justify-end gap-2.5 bg-slate-50/50">
              <button
                type="button"
                onClick={() => setReportModalOpen(false)}
                className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={handleExecuteModalReport}
                disabled={isGeneratingReport}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold transition-all shadow-xs cursor-pointer ${
                  reportSuccess
                    ? 'bg-emerald-700 text-white'
                    : 'bg-emerald-600 hover:bg-emerald-700 active:scale-95 text-white'
                }`}
              >
                {isGeneratingReport ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin text-white" />
                    <span>Preparing {selectedFormat.toUpperCase()}...</span>
                  </>
                ) : reportSuccess ? (
                  <>
                    <Check className="w-4 h-4 text-white" />
                    <span>{selectedFormat.toUpperCase()} Downloaded!</span>
                  </>
                ) : (
                  <>
                    <FileDown className="w-4 h-4 text-white" />
                    <span>Download {selectedFormat.toUpperCase()} Report</span>
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
