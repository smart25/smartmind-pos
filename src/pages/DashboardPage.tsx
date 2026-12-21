import React, { useMemo, useState } from 'react';
import {
  Package,
  AlertTriangle,
  TrendingUp,
  ArrowRight,
  FileText,
  BookOpen,
  Truck,
  ClipboardCheck,
  BarChart3,
  Printer,
  Calendar,
  Plus,
  SlidersHorizontal,
  Boxes,
  Clock,
} from 'lucide-react';
import {
  AppView,
  Business,
  DebtCustomer,
  Invoice,
  Product,
  SaleTransaction,
  Shop,
  User,
} from '../types/pos';
import {
  canUserAccessView,
  formatCurrency,
  getShopDashboardMetrics,
  getTodayYmd,
} from '../utils/posCalculations';

interface DashboardPageProps {
  business: Business;
  shop: Shop;
  currentUser?: User;
  businessUsers?: User[];
  businessShops?: Shop[];
  shopProducts: Product[];
  shopSales: SaleTransaction[];
  shopInvoices?: Invoice[];
  shopDebtCustomers?: DebtCustomer[];
  pendingSyncCount: number;
  dataMode?: 'live' | 'offline_live' | 'demo';
  onNavigate: (view: AppView) => void;
  onSelectTransaction: (sale: SaleTransaction) => void;
  onResetUserPassword?: (userId: string, newPassword: string) => void;
}

type OverviewPeriod = 'today' | '7d' | '30d';

function getGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good Morning';
  if (hour < 17) return 'Good Afternoon';
  return 'Good Evening';
}

function formatCompactAxisValue(value: number, symbol: string): string {
  if (value === 0) return `${symbol}0`;
  if (value >= 1_000_000) {
    const m = value / 1_000_000;
    return `${symbol}${Number.isInteger(m) ? m : m.toFixed(1)}M`;
  }
  if (value >= 1_000) {
    const k = value / 1_000;
    return `${symbol}${Number.isInteger(k) ? k : k.toFixed(0)}k`;
  }
  return `${symbol}${Math.round(value)}`;
}

function addDaysYmd(baseYmd: string, offsetDays: number): string {
  const [y, m, d] = baseYmd.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + offsetDays);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function getShortWeekday(ymd: string): string {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return dt.toLocaleDateString('en-US', { weekday: 'short' });
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  business,
  shop,
  currentUser,
  shopProducts,
  shopSales,
  shopInvoices = [],
  shopDebtCustomers = [],
  pendingSyncCount,
  dataMode = 'live',
  onNavigate,
  onSelectTransaction,
}) => {
  const [period, setPeriod] = useState<OverviewPeriod>('today');
  const [hoveredDayIndex, setHoveredDayIndex] = useState<number | null>(null);

  const isDemo = dataMode === 'demo';
  const todayYmd = getTodayYmd();
  const symbol = business.currencySymbol;
  const metrics = getShopDashboardMetrics(shop, shopProducts, shopSales, todayYmd);

  const validSales = useMemo(
    () =>
      shopSales.filter(
        (s) => s.status !== 'voided_demo' && s.status !== 'refunded_demo'
      ),
    [shopSales]
  );

  const periodStartYmd = useMemo(() => {
    if (period === 'today') return todayYmd;
    if (period === '7d') return addDaysYmd(todayYmd, -6);
    return addDaysYmd(todayYmd, -29);
  }, [period, todayYmd]);

  const periodSales = useMemo(
    () =>
      validSales.filter((s) => {
        const ymd = (s.createdAt || '').slice(0, 10);
        return ymd >= periodStartYmd && ymd <= todayYmd;
      }),
    [validSales, periodStartYmd, todayYmd]
  );

  const periodSalesTotal = useMemo(
    () => periodSales.reduce((sum, s) => sum + (s.totalAmount || 0), 0),
    [periodSales]
  );

  const activeProducts = useMemo(
    () => shopProducts.filter((p) => p.isActive),
    [shopProducts]
  );

  const lowStockProducts = useMemo(
    () => activeProducts.filter((p) => p.stockQuantity <= p.reorderLevel),
    [activeProducts]
  );

  const outOfStockCount = useMemo(
    () => activeProducts.filter((p) => p.stockQuantity <= 0).length,
    [activeProducts]
  );

  const totalStockValue = useMemo(
    () =>
      activeProducts.reduce(
        (sum, p) => sum + Math.max(0, p.stockQuantity) * (p.sellingPrice || 0),
        0
      ),
    [activeProducts]
  );

  const unpaidInvoices = useMemo(
    () =>
      shopInvoices.filter(
        (inv) =>
          inv.status !== 'paid' &&
          inv.status !== 'cancelled' &&
          (inv.balanceRemaining || 0) > 0
      ),
    [shopInvoices]
  );

  const debtCustomersWithBalance = useMemo(
    () => shopDebtCustomers.filter((c) => (c.balanceRemaining || 0) > 0),
    [shopDebtCustomers]
  );

  const totalDueAmount = useMemo(() => {
    const invoiceDue = unpaidInvoices.reduce(
      (sum, inv) => sum + (inv.balanceRemaining || 0),
      0
    );
    const debtDue = debtCustomersWithBalance.reduce(
      (sum, c) => sum + (c.balanceRemaining || 0),
      0
    );
    return invoiceDue + debtDue;
  }, [unpaidInvoices, debtCustomersWithBalance]);

  const dueCount = unpaidInvoices.length + debtCustomersWithBalance.length;

  // Build 7-day sales trend data (ending today)
  const sevenDayTrend = useMemo(() => {
    const days: { ymd: string; label: string; total: number; count: number }[] =
      [];
    for (let i = 6; i >= 0; i--) {
      const ymd = addDaysYmd(todayYmd, -i);
      const daySales = validSales.filter(
        (s) => (s.createdAt || '').slice(0, 10) === ymd
      );
      days.push({
        ymd,
        label: getShortWeekday(ymd),
        total: daySales.reduce((sum, s) => sum + (s.totalAmount || 0), 0),
        count: daySales.length,
      });
    }
    return days;
  }, [validSales, todayYmd]);

  const recentSales = useMemo(() => {
    const source = periodSales.length > 0 ? periodSales : validSales;
    return [...source]
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      .slice(0, 6);
  }, [periodSales, validSales]);

  // SVG Chart Geometry
  const chartWidth = 640;
  const chartHeight = 200;
  const padLeft = 56;
  const padRight = 18;
  const padTop = 18;
  const padBottom = 28;
  const innerW = chartWidth - padLeft - padRight;
  const innerH = chartHeight - padTop - padBottom;

  const maxChartValue = useMemo(() => {
    const peak = Math.max(...sevenDayTrend.map((d) => d.total), 0);
    if (peak <= 0) return 10000;
    const magnitude = Math.pow(10, Math.floor(Math.log10(peak)));
    return Math.ceil((peak * 1.15) / magnitude) * magnitude;
  }, [sevenDayTrend]);

  const chartPoints = useMemo(() => {
    return sevenDayTrend.map((d, idx) => {
      const x =
        padLeft +
        (sevenDayTrend.length > 1 ? (idx / (sevenDayTrend.length - 1)) * innerW : innerW / 2);
      const ratio = maxChartValue > 0 ? d.total / maxChartValue : 0;
      const y = padTop + innerH - ratio * innerH;
      return { ...d, x, y };
    });
  }, [sevenDayTrend, innerW, innerH, maxChartValue]);

  const linePath = useMemo(() => {
    if (chartPoints.length === 0) return '';
    return chartPoints
      .map((pt, idx) => `${idx === 0 ? 'M' : 'L'} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
      .join(' ');
  }, [chartPoints]);

  const areaPath = useMemo(() => {
    if (chartPoints.length === 0) return '';
    const baseY = (padTop + innerH).toFixed(1);
    const firstX = chartPoints[0].x.toFixed(1);
    const lastX = chartPoints[chartPoints.length - 1].x.toFixed(1);
    return `${linePath} L ${lastX} ${baseY} L ${firstX} ${baseY} Z`;
  }, [linePath, chartPoints, innerH]);

  const activeTooltipIndex =
    hoveredDayIndex !== null ? hoveredDayIndex : chartPoints.length - 1;
  const activePoint = chartPoints[activeTooltipIndex];

  const canAccess = (view: AppView) =>
    !currentUser || canUserAccessView(currentUser, view);

  const quickShortcuts = (
    [
      {
        label: 'Debt Book',
        view: 'debt_book' as AppView,
        icon: <BookOpen className="w-4 h-4" />,
        bgClass: 'bg-violet-50',
        textClass: 'text-violet-600',
      },
      {
        label: 'Invoices',
        view: 'invoices' as AppView,
        icon: <FileText className="w-4 h-4" />,
        bgClass: 'bg-amber-50',
        textClass: 'text-amber-600',
      },
      {
        label: 'Add Supplies',
        view: 'suppliers' as AppView,
        icon: <Truck className="w-4 h-4" />,
        bgClass: 'bg-sky-50',
        textClass: 'text-sky-600',
      },
      {
        label: 'End of Day',
        view: 'end_of_day' as AppView,
        icon: <ClipboardCheck className="w-4 h-4" />,
        bgClass: 'bg-emerald-50',
        textClass: 'text-emerald-600',
      },
      {
        label: 'Reports',
        view: 'reports' as AppView,
        icon: <BarChart3 className="w-4 h-4" />,
        bgClass: 'bg-indigo-50',
        textClass: 'text-indigo-600',
      },
      {
        label: 'Printer Setup',
        view: 'settings' as AppView,
        icon: <Printer className="w-4 h-4" />,
        bgClass: 'bg-rose-50',
        textClass: 'text-rose-600',
      },
    ] as {
      label: string;
      view: AppView;
      icon: React.ReactNode;
      bgClass: string;
      textClass: string;
    }[]
  ).filter((item) => canAccess(item.view));

  const periodLabel =
    period === 'today'
      ? "Today's Sales"
      : period === '7d'
      ? 'Last 7 Days Sales'
      : 'Last 30 Days Sales';

  return (
    <div className="p-3.5 sm:p-5 lg:p-6 space-y-4 sm:space-y-5 max-w-[1440px] mx-auto">
      {/* Greeting & Period Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg sm:text-xl font-bold text-slate-900">
              {getGreeting()} — {shop.name}
            </h2>
            <span
              className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                isDemo
                  ? 'bg-amber-50 border-amber-200 text-amber-800'
                  : 'bg-emerald-50 border-emerald-200 text-emerald-800'
              }`}
            >
              {dataMode === 'live'
                ? 'Live Cloud'
                : dataMode === 'offline_live'
                ? 'Offline Mode'
                : 'Demo Mode'}
            </span>
            {pendingSyncCount > 0 && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 border border-amber-200 text-amber-800">
                <Clock className="w-3 h-3" />
                {pendingSyncCount} waiting sync
              </span>
            )}
          </div>
          <p className="text-xs text-slate-500 mt-0.5">
            Showing an overview of your shop performance ({shop.code})
          </p>
        </div>

        <div className="flex items-center gap-1.5 bg-white border border-slate-200 rounded-xl p-1 self-start sm:self-auto">
          <Calendar className="w-3.5 h-3.5 text-slate-400 ml-2 mr-0.5" />
          {(
            [
              { id: 'today', label: 'Today' },
              { id: '7d', label: '7 Days' },
              { id: '30d', label: '30 Days' },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setPeriod(opt.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                period === opt.id
                  ? 'bg-emerald-600 text-white'
                  : 'text-slate-600 hover:bg-slate-100'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Main 2-Column Workspace Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left 8 Columns: 4 KPI Cards + 7-Day Chart + Recent Transactions */}
        <div className="lg:col-span-8 space-y-5">
          {/* 4 Simple Summary Cards */}
          <section
            aria-label="Shop Overview Summary"
            className="grid grid-cols-2 sm:grid-cols-4 gap-3"
          >
            {/* 1. Sales */}
            <button
              type="button"
              onClick={() => canAccess('sales') && onNavigate('sales')}
              className="text-left bg-white rounded-xl border border-slate-200 p-3.5 sm:p-4 hover:border-emerald-300 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-500">
                <span className="truncate">{periodLabel}</span>
                <TrendingUp className="w-4 h-4 text-emerald-600 shrink-0" />
              </div>
              <p className="text-lg sm:text-xl font-bold tabular-nums text-emerald-700 mt-1.5 truncate">
                {formatCurrency(periodSalesTotal, symbol)}
              </p>
              <p className="text-[11px] text-slate-500 mt-1 truncate">
                {periodSales.length} receipt{periodSales.length === 1 ? '' : 's'}
              </p>
            </button>

            {/* 2. Invoices & Debt Due */}
            <button
              type="button"
              onClick={() =>
                canAccess('invoices')
                  ? onNavigate('invoices')
                  : canAccess('debt_book') && onNavigate('debt_book')
              }
              className="text-left bg-white rounded-xl border border-slate-200 p-3.5 sm:p-4 hover:border-amber-300 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-500">
                <span className="truncate">Invoices &amp; Debt Due</span>
                <FileText className="w-4 h-4 text-amber-600 shrink-0" />
              </div>
              <p className="text-lg sm:text-xl font-bold tabular-nums text-slate-900 mt-1.5 truncate">
                {formatCurrency(totalDueAmount, symbol)}
              </p>
              <p className="text-[11px] text-amber-700 font-medium mt-1 truncate">
                {dueCount} pending balance{dueCount === 1 ? '' : 's'}
              </p>
            </button>

            {/* 3. Low / Out of Stock */}
            <button
              type="button"
              onClick={() => canAccess('inventory') && onNavigate('inventory')}
              className="text-left bg-white rounded-xl border border-slate-200 p-3.5 sm:p-4 hover:border-rose-300 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-500">
                <span className="truncate">Low / Out of Stock</span>
                <AlertTriangle
                  className={`w-4 h-4 shrink-0 ${
                    lowStockProducts.length > 0 ? 'text-rose-500' : 'text-slate-400'
                  }`}
                />
              </div>
              <p
                className={`text-lg sm:text-xl font-bold tabular-nums mt-1.5 ${
                  lowStockProducts.length > 0 ? 'text-rose-600' : 'text-slate-900'
                }`}
              >
                {lowStockProducts.length} item{lowStockProducts.length === 1 ? '' : 's'}
              </p>
              <p className="text-[11px] text-slate-500 mt-1 truncate">
                {outOfStockCount > 0
                  ? `${outOfStockCount} out of stock`
                  : 'Stock levels healthy'}
              </p>
            </button>

            {/* 4. Total Stock Value */}
            <button
              type="button"
              onClick={() => canAccess('inventory') && onNavigate('inventory')}
              className="text-left bg-white rounded-xl border border-slate-200 p-3.5 sm:p-4 hover:border-slate-300 transition-colors cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2 text-xs font-medium text-slate-500">
                <span className="truncate">Total Stock Value</span>
                <Boxes className="w-4 h-4 text-slate-500 shrink-0" />
              </div>
              <p className="text-lg sm:text-xl font-bold tabular-nums text-slate-900 mt-1.5 truncate">
                {formatCurrency(totalStockValue, symbol)}
              </p>
              <p className="text-[11px] text-slate-500 mt-1 truncate">
                {activeProducts.length} products in stock
              </p>
            </button>
          </section>

          {/* 7-Day Sales Trend Chart */}
          <section className="bg-white rounded-xl border border-slate-200 p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  7-Day Sales Trend
                </h3>
                <p className="text-xs text-slate-500">
                  Daily sales totals for the past 7 days
                </p>
              </div>
              {activePoint && (
                <div className="px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-xs">
                  <span className="font-semibold text-emerald-900">
                    {activePoint.label} ({activePoint.ymd}):
                  </span>{' '}
                  <span className="font-bold tabular-nums text-emerald-700">
                    {formatCurrency(activePoint.total, symbol)}
                  </span>{' '}
                  <span className="text-emerald-700/80">
                    ({activePoint.count} sale{activePoint.count === 1 ? '' : 's'})
                  </span>
                </div>
              )}
            </div>

            <div className="w-full overflow-hidden">
              <svg
                viewBox={`0 0 ${chartWidth} ${chartHeight}`}
                className="w-full h-48 sm:h-52 select-none"
                role="img"
                aria-label="7-Day Sales Trend Line Chart"
              >
                <defs>
                  <linearGradient id="salesTrendFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#059669" stopOpacity="0.22" />
                    <stop offset="100%" stopColor="#059669" stopOpacity="0.01" />
                  </linearGradient>
                </defs>

                {/* Horizontal Gridlines & Y-Axis Labels */}
                {[0, 0.25, 0.5, 0.75, 1].map((tick) => {
                  const y = padTop + innerH - tick * innerH;
                  const val = maxChartValue * tick;
                  return (
                    <g key={tick}>
                      <line
                        x1={padLeft}
                        y1={y}
                        x2={chartWidth - padRight}
                        y2={y}
                        stroke="#e2e8f0"
                        strokeDasharray={tick === 0 ? undefined : '3 3'}
                        strokeWidth="1"
                      />
                      <text
                        x={padLeft - 8}
                        y={y + 3.5}
                        textAnchor="end"
                        fontSize="10"
                        fill="#64748b"
                      >
                        {formatCompactAxisValue(val, symbol)}
                      </text>
                    </g>
                  );
                })}

                {/* Area & Line */}
                {areaPath && <path d={areaPath} fill="url(#salesTrendFill)" />}
                {linePath && (
                  <path
                    d={linePath}
                    fill="none"
                    stroke="#059669"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                )}

                {/* Day Dots, Labels & Hover Targets */}
                {chartPoints.map((pt, idx) => {
                  const isActive = idx === activeTooltipIndex;
                  return (
                    <g
                      key={pt.ymd}
                      className="cursor-pointer"
                      onMouseEnter={() => setHoveredDayIndex(idx)}
                      onClick={() => setHoveredDayIndex(idx)}
                    >
                      {isActive && (
                        <line
                          x1={pt.x}
                          y1={padTop}
                          x2={pt.x}
                          y2={padTop + innerH}
                          stroke="#10b981"
                          strokeDasharray="3 3"
                          strokeWidth="1"
                        />
                      )}
                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={isActive ? 5.5 : 3.5}
                        fill={isActive ? '#059669' : '#ffffff'}
                        stroke="#059669"
                        strokeWidth="2.2"
                      />
                      <text
                        x={pt.x}
                        y={chartHeight - 7}
                        textAnchor="middle"
                        fontSize="11"
                        fontWeight={isActive ? '700' : '500'}
                        fill={isActive ? '#0f172a' : '#64748b'}
                      >
                        {pt.label}
                      </text>
                      {/* Invisible wider hit area for easy mobile/desktop tap */}
                      <rect
                        x={pt.x - 24}
                        y={padTop}
                        width="48"
                        height={innerH + 20}
                        fill="transparent"
                      />
                    </g>
                  );
                })}
              </svg>
            </div>
          </section>

          {/* Recent Transactions */}
          <section className="bg-white rounded-xl border border-slate-200 overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-slate-100 flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Recent Transactions
                </h3>
                <p className="text-xs text-slate-500">
                  Latest receipts recorded at {shop.name}
                </p>
              </div>
              {canAccess('sales') && (
                <button
                  type="button"
                  onClick={() => onNavigate('sales')}
                  className="px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-semibold flex items-center gap-1 cursor-pointer transition-colors"
                >
                  <span>See All</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {recentSales.length === 0 ? (
              <div className="p-8 text-center">
                <p className="text-sm font-medium text-slate-700">
                  No sales recorded yet for this period.
                </p>
                {canAccess('pos') && (
                  <button
                    type="button"
                    onClick={() => onNavigate('pos')}
                    className="mt-3 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg cursor-pointer"
                  >
                    + New Sale
                  </button>
                )}
              </div>
            ) : (
              <>
                <div className="hidden sm:block overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-100 bg-slate-50/70 text-xs text-slate-500">
                        <th className="py-2.5 px-4 font-semibold">Receipt #</th>
                        <th className="py-2.5 px-3 font-semibold">Cashier</th>
                        <th className="py-2.5 px-3 font-semibold">Payment</th>
                        <th className="py-2.5 px-3 font-semibold text-right">Items</th>
                        <th className="py-2.5 px-3 font-semibold text-right">Amount</th>
                        <th className="py-2.5 px-3 font-semibold">Status</th>
                        <th className="py-2.5 px-4 font-semibold text-right">Time</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 text-xs">
                      {recentSales.map((sale) => {
                        const itemCount = sale.items.reduce(
                          (sum, i) => sum + (i.quantity || 0),
                          0
                        );
                        return (
                          <tr
                            key={sale.id}
                            onClick={() => {
                              onSelectTransaction(sale);
                              onNavigate('sales');
                            }}
                            className="hover:bg-slate-50/80 transition-colors cursor-pointer"
                          >
                            <td className="py-3 px-4 font-semibold text-emerald-700 whitespace-nowrap">
                              {sale.receiptNumber}
                            </td>
                            <td className="py-3 px-3 text-slate-700 whitespace-nowrap">
                              {sale.cashierName}
                            </td>
                            <td className="py-3 px-3 text-slate-600 capitalize whitespace-nowrap">
                              {sale.paymentMethod.replace('_', ' ')}
                            </td>
                            <td className="py-3 px-3 text-right tabular-nums text-slate-600">
                              {itemCount}
                            </td>
                            <td className="py-3 px-3 text-right tabular-nums font-bold text-slate-900 whitespace-nowrap">
                              {formatCurrency(sale.totalAmount, symbol)}
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap">
                              <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700">
                                Paid
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right tabular-nums text-slate-500 whitespace-nowrap">
                              {sale.createdAt.includes(' ')
                                ? sale.createdAt.split(' ').slice(1).join(' ')
                                : sale.createdAt}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Card List (< sm) */}
                <div className="sm:hidden divide-y divide-slate-100 text-xs">
                  {recentSales.map((sale) => (
                    <button
                      key={sale.id}
                      type="button"
                      onClick={() => {
                        onSelectTransaction(sale);
                        onNavigate('sales');
                      }}
                      className="w-full text-left p-3.5 space-y-1.5 hover:bg-slate-50/80 transition-colors cursor-pointer"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-emerald-700">
                          {sale.receiptNumber}
                        </span>
                        <span className="font-bold tabular-nums text-slate-900 text-sm">
                          {formatCurrency(sale.totalAmount, symbol)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-slate-500 text-[11px]">
                        <span>
                          {sale.cashierName} ·{' '}
                          <span className="capitalize">
                            {sale.paymentMethod.replace('_', ' ')}
                          </span>
                        </span>
                        <span className="tabular-nums">
                          {sale.createdAt.includes(' ')
                            ? sale.createdAt.split(' ').slice(1).join(' ')
                            : sale.createdAt}
                        </span>
                      </div>
                    </button>
                  ))}
                </div>
              </>
            )}
          </section>
        </div>

        {/* Right 4 Columns: Quick Actions Panel */}
        <aside className="lg:col-span-4 bg-white rounded-xl border border-slate-200 p-4 sm:p-5 space-y-4">
          <div>
            <h3 className="text-base font-bold text-slate-900">Quick Actions</h3>
            <p className="text-xs text-slate-500">
              Start common daily tasks in one tap
            </p>
          </div>

          {/* 3 Prominent Action Rows */}
          <div className="space-y-3">
            {canAccess('pos') && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-500">
                    Point of Sale
                  </p>
                  <p className="text-base font-bold tabular-nums text-emerald-700 truncate mt-0.5">
                    {formatCurrency(metrics.todaysSalesTotal, symbol)} today
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('pos')}
                  className="px-3.5 py-2 min-h-[40px] bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold rounded-lg flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>New Sale</span>
                </button>
              </div>
            )}

            {canAccess('inventory') && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-500">
                    Products in Stock
                  </p>
                  <p className="text-base font-bold tabular-nums text-slate-900 truncate mt-0.5">
                    {activeProducts.length} items
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('inventory')}
                  className="px-3.5 py-2 min-h-[40px] bg-white hover:bg-slate-100 text-slate-800 border border-slate-200 text-xs font-semibold rounded-lg flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                >
                  <Package className="w-3.5 h-3.5 text-slate-500" />
                  <span>+ Add Product</span>
                </button>
              </div>
            )}

            {canAccess('inventory') && (
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-medium text-slate-500">
                    Stock Alerts
                  </p>
                  <p
                    className={`text-base font-bold tabular-nums truncate mt-0.5 ${
                      lowStockProducts.length > 0
                        ? 'text-rose-600'
                        : 'text-slate-900'
                    }`}
                  >
                    {lowStockProducts.length} low stock
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('inventory')}
                  className="px-3.5 py-2 min-h-[40px] bg-white hover:bg-slate-100 text-slate-800 border border-slate-200 text-xs font-semibold rounded-lg flex items-center gap-1.5 shrink-0 cursor-pointer transition-colors"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-slate-500" />
                  <span>Restock / Adjust</span>
                </button>
              </div>
            )}
          </div>

          {/* 2x3 Shortcut Icon Grid */}
          {quickShortcuts.length > 0 && (
            <div className="pt-2 border-t border-slate-100">
              <div className="grid grid-cols-3 gap-2.5">
                {quickShortcuts.map((shortcut) => (
                  <button
                    key={shortcut.label}
                    type="button"
                    onClick={() => onNavigate(shortcut.view)}
                    className="flex flex-col items-center justify-center gap-2 p-3 rounded-xl border border-slate-100 hover:border-slate-200 hover:bg-slate-50/80 transition-colors cursor-pointer min-h-[82px]"
                  >
                    <span
                      className={`w-10 h-10 rounded-xl flex items-center justify-center ${shortcut.bgClass} ${shortcut.textClass}`}
                    >
                      {shortcut.icon}
                    </span>
                    <span className="text-[11px] font-semibold text-slate-700 text-center leading-tight">
                      {shortcut.label}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Quick Shop Summary Footer */}
          <div className="pt-3 border-t border-slate-100 text-xs text-slate-500 flex items-center justify-between">
            <span>Cash Sales Today</span>
            <span className="font-bold tabular-nums text-slate-900">
              {formatCurrency(metrics.cashSalesTotal, symbol)}
            </span>
          </div>
          <div className="text-xs text-slate-500 flex items-center justify-between">
            <span>Transfer &amp; POS Card</span>
            <span className="font-bold tabular-nums text-slate-900">
              {formatCurrency(metrics.transferAndOtherTotal, symbol)}
            </span>
          </div>
        </aside>
      </div>
    </div>
  );
};
