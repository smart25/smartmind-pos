import React, { useMemo, useState, useEffect } from 'react';
import {
  X,
  Info,
  Layers,
  History,
  ArrowUpDown,
  Edit3,
  Trash2,
  Package,
  Calendar,
  ShoppingBag,
  AlertTriangle,
  TrendingUp,
  RotateCcw,
  Tag,
  ArrowLeftRight,
  PlusCircle,
  User as UserIcon,
  ChevronLeft,
  ChevronRight,
} from 'lucide-react';
import {
  Product,
  ProductTransfer,
  SaleTransaction,
  Shop,
  StockAdjustment,
} from '../../types/pos';
import { formatCurrency, getTodayYmd } from '../../utils/posCalculations';
import {
  buildProductHistory,
  ProductHistoryEventKind,
  ProductHistoryPeriod,
} from '../../utils/productHistory';

interface ProductDetailsDrawerProps {
  product: Product;
  shop: Shop;
  currencySymbol: string;
  adjustments: StockAdjustment[];
  sales: SaleTransaction[];
  transfers: ProductTransfer[];
  onClose: () => void;
  onEdit: (product: Product) => void;
  onAdjustStock: (product: Product) => void;
  onDelete?: (product: Product) => void;
}

type DrawerTab = 'info' | 'pricing' | 'history';
type HistoryCategoryFilter = 'all' | 'sold' | 'restocked' | 'damaged';

const EVENTS_PER_PAGE = 10;

function formatUnitPlural(unit: string | undefined, qty: number): string {
  const clean = (unit || 'Unit').trim() || 'Unit';
  if (Math.abs(qty) === 1) return clean;
  return clean.toLowerCase().endsWith('s') ? clean : `${clean}s`;
}

export const ProductDetailsDrawer: React.FC<ProductDetailsDrawerProps> = ({
  product,
  shop,
  currencySymbol,
  adjustments,
  sales,
  transfers,
  onClose,
  onEdit,
  onAdjustStock,
  onDelete,
}) => {
  const [activeTab, setActiveTab] = useState<DrawerTab>('info');
  const [historyPeriod, setHistoryPeriod] =
    useState<ProductHistoryPeriod>('all');
  const [historyCategory, setHistoryCategory] =
    useState<HistoryCategoryFilter>('all');
  const [page, setPage] = useState(1);

  const todayYmd = getTodayYmd();

  useEffect(() => {
    setHistoryCategory('all');
  }, [product.id]);

  useEffect(() => {
    setPage(1);
  }, [product.id, historyPeriod, historyCategory]);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [onClose]);

  const history = useMemo(
    () =>
      buildProductHistory({
        product,
        adjustments,
        sales,
        transfers,
        shopId: shop.id,
        period: historyPeriod,
        todayYmd,
        currencySymbol,
      }),
    [
      product,
      adjustments,
      sales,
      transfers,
      shop.id,
      historyPeriod,
      todayYmd,
      currencySymbol,
    ]
  );

  const filteredEvents = useMemo(() => {
    if (historyCategory === 'sold') {
      return history.events.filter((ev) => ev.kind === 'sale');
    }
    if (historyCategory === 'restocked') {
      return history.events.filter(
        (ev) =>
          ev.kind === 'restock' ||
          ev.kind === 'add_stock' ||
          ev.kind === 'created' ||
          ev.kind === 'transfer_in'
      );
    }
    if (historyCategory === 'damaged') {
      return history.events.filter((ev) => ev.kind === 'damage_spoilage');
    }
    return history.events;
  }, [history.events, historyCategory]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredEvents.length / EVENTS_PER_PAGE)
  );
  const currentPage = Math.min(page, totalPages);
  const pagedEvents = filteredEvents.slice(
    (currentPage - 1) * EVENTS_PER_PAGE,
    currentPage * EVENTS_PER_PAGE
  );

  const isLowStock = product.stockQuantity <= product.reorderLevel;
  const costValue = Math.max(0, product.stockQuantity) * (product.costPrice || 0);
  const sellingValue =
    Math.max(0, product.stockQuantity) * (product.sellingPrice || 0);
  const unitProfit = (product.sellingPrice || 0) - (product.costPrice || 0);
  const totalMargin = sellingValue - costValue;

  const renderEventIcon = (kind: ProductHistoryEventKind) => {
    switch (kind) {
      case 'created':
        return (
          <span className="w-8 h-8 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center shrink-0">
            <PlusCircle className="w-4 h-4" />
          </span>
        );
      case 'restock':
      case 'add_stock':
        return (
          <span className="w-8 h-8 rounded-lg bg-sky-50 border border-sky-200 text-sky-700 flex items-center justify-center shrink-0">
            <Package className="w-4 h-4" />
          </span>
        );
      case 'damage_spoilage':
        return (
          <span className="w-8 h-8 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 flex items-center justify-center shrink-0">
            <AlertTriangle className="w-4 h-4" />
          </span>
        );
      case 'return_in':
        return (
          <span className="w-8 h-8 rounded-lg bg-purple-50 border border-purple-200 text-purple-700 flex items-center justify-center shrink-0">
            <RotateCcw className="w-4 h-4" />
          </span>
        );
      case 'price_change':
        return (
          <span className="w-8 h-8 rounded-lg bg-amber-50 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
            <Tag className="w-4 h-4" />
          </span>
        );
      case 'sale':
        return (
          <span className="w-8 h-8 rounded-lg bg-indigo-50 border border-indigo-200 text-indigo-700 flex items-center justify-center shrink-0">
            <ShoppingBag className="w-4 h-4" />
          </span>
        );
      case 'transfer_in':
      case 'transfer_out':
        return (
          <span className="w-8 h-8 rounded-lg bg-teal-50 border border-teal-200 text-teal-700 flex items-center justify-center shrink-0">
            <ArrowLeftRight className="w-4 h-4" />
          </span>
        );
      default:
        return (
          <span className="w-8 h-8 rounded-lg bg-slate-100 border border-slate-200 text-slate-600 flex items-center justify-center shrink-0">
            <ArrowUpDown className="w-4 h-4" />
          </span>
        );
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-slate-950/50 backdrop-blur-[1px]"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Product details for ${product.name}`}
    >
      <aside
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg h-full bg-white shadow-2xl border-l border-slate-200 flex flex-col overflow-hidden"
      >
        {/* Drawer Header */}
        <div className="px-5 py-4 border-b border-slate-200 bg-slate-50/70 shrink-0">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-base font-bold text-slate-900 truncate">
                  {product.name}
                </h2>
                <span className="px-2 py-0.5 rounded text-[11px] font-mono font-semibold bg-slate-200/70 text-slate-800 shrink-0">
                  {product.sku}
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-0.5">
                {shop.name} ({shop.code}) · {product.categoryName}
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close product details"
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-200/70 transition-colors cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* 3 Tabs */}
          <div
            role="tablist"
            aria-label="Product detail tabs"
            className="mt-4 grid grid-cols-3 gap-1.5 bg-slate-200/60 p-1 rounded-lg"
          >
            {(
              [
                { id: 'info', label: 'Information', icon: Info },
                { id: 'pricing', label: 'Qty & Pricing', icon: Layers },
                { id: 'history', label: 'History', icon: History },
              ] as const
            ).map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveTab(tab.id)}
                  className={`px-2.5 py-2 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                    isActive
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Icon
                    className={`w-3.5 h-3.5 ${
                      isActive ? 'text-emerald-600' : 'text-slate-400'
                    }`}
                  />
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* TAB 1: INFORMATION */}
          {activeTab === 'info' && (
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 col-span-2">
                  <span className="text-[11px] font-medium text-slate-500 block">
                    Product Name
                  </span>
                  <p className="text-sm font-bold text-slate-900 mt-0.5">
                    {product.name}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-[11px] font-medium text-slate-500 block">
                    Category
                  </span>
                  <p className="font-semibold text-slate-900 mt-0.5">
                    {product.categoryName || 'General'}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-[11px] font-medium text-slate-500 block">
                    Unit
                  </span>
                  <p className="font-semibold text-slate-900 mt-0.5">
                    {product.unit || 'Unit'}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-[11px] font-medium text-slate-500 block">
                    SKU
                  </span>
                  <p className="font-mono font-semibold text-slate-900 mt-0.5">
                    {product.sku}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-[11px] font-medium text-slate-500 block">
                    Barcode
                  </span>
                  <p className="font-mono font-semibold text-slate-900 mt-0.5 break-all">
                    {product.barcode || 'Not Captured'}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-[11px] font-medium text-slate-500 block flex items-center gap-1">
                    <Calendar className="w-3 h-3 text-slate-400" />
                    Expiry Date
                  </span>
                  <p className="font-semibold text-slate-900 mt-0.5">
                    {product.hasExpiry && product.expiryDate
                      ? product.expiryDate
                      : 'Not Captured'}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-[11px] font-medium text-slate-500 block">
                    Low Stock Alert Qty
                  </span>
                  <p className="font-semibold text-slate-900 mt-0.5">
                    Reorder ≤ {product.reorderLevel}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-[11px] font-medium text-slate-500 block">
                    Status
                  </span>
                  <span
                    className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold mt-0.5 ${
                      product.isActive
                        ? 'bg-emerald-100 text-emerald-800'
                        : 'bg-slate-200 text-slate-700'
                    }`}
                  >
                    {product.isActive ? 'Active' : 'Inactive'}
                  </span>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-[11px] font-medium text-slate-500 block">
                    Date Added
                  </span>
                  <p className="font-semibold text-slate-900 mt-0.5">
                    {product.createdAt || product.updatedAt || '—'}
                  </p>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 col-span-2">
                  <span className="text-[11px] font-medium text-slate-500 block">
                    Last Updated
                  </span>
                  <p className="font-semibold text-slate-900 mt-0.5">
                    {product.updatedAt || '—'}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: QUANTITY & PRICING */}
          {activeTab === 'pricing' && (
            <div className="space-y-4">
              {/* Highlighted Stock Card */}
              <div
                className={`p-4 rounded-xl border flex items-center justify-between gap-3 ${
                  isLowStock
                    ? 'bg-amber-50 border-amber-200'
                    : 'bg-emerald-50/70 border-emerald-200'
                }`}
              >
                <div>
                  <span
                    className={`text-[11px] font-semibold uppercase tracking-wide block ${
                      isLowStock ? 'text-amber-800' : 'text-emerald-800'
                    }`}
                  >
                    Available Quantity
                  </span>
                  <p
                    className={`text-2xl font-bold tabular-nums mt-0.5 ${
                      isLowStock ? 'text-amber-900' : 'text-emerald-900'
                    }`}
                  >
                    {product.stockQuantity} {formatUnitPlural(product.unit, product.stockQuantity)}
                  </p>
                  <p className="text-[11px] text-slate-600 mt-0.5">
                    {isLowStock
                      ? `At or below reorder alert (≤ ${product.reorderLevel})`
                      : `Reorder alert set at ≤ ${product.reorderLevel}`}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => onAdjustStock(product)}
                  className="px-3.5 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0 transition-colors"
                >
                  <ArrowUpDown className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Adjust Quantity</span>
                </button>
              </div>

              {/* 2x2 Pricing & Valuation Grid */}
              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-[11px] font-medium text-slate-500 block">
                    Purchase (Cost) Price
                  </span>
                  <p className="text-base font-bold tabular-nums text-slate-900 mt-1">
                    {formatCurrency(product.costPrice, currencySymbol)}
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-[11px] font-medium text-slate-500 block">
                    Selling Price
                  </span>
                  <p className="text-base font-bold tabular-nums text-emerald-700 mt-1">
                    {formatCurrency(product.sellingPrice, currencySymbol)}
                  </p>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-[11px] font-medium text-slate-500 block">
                    Purchase Price Value
                  </span>
                  <p className="text-base font-bold tabular-nums text-slate-900 mt-1">
                    {formatCurrency(costValue, currencySymbol)}
                  </p>
                  <span className="text-[10px] text-slate-500">
                    {product.stockQuantity} ×{' '}
                    {formatCurrency(product.costPrice, currencySymbol)}
                  </span>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200">
                  <span className="text-[11px] font-medium text-slate-500 block">
                    Selling Price Value
                  </span>
                  <p className="text-base font-bold tabular-nums text-emerald-700 mt-1">
                    {formatCurrency(sellingValue, currencySymbol)}
                  </p>
                  <span className="text-[10px] text-slate-500">
                    {product.stockQuantity} ×{' '}
                    {formatCurrency(product.sellingPrice, currencySymbol)}
                  </span>
                </div>
              </div>

              {/* Margin Summary */}
              <div className="p-3.5 rounded-xl border border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2 text-xs">
                <div className="flex items-center gap-2 text-slate-700">
                  <TrendingUp className="w-4 h-4 text-emerald-600 shrink-0" />
                  <span>
                    Profit per {product.unit}:{' '}
                    <strong className="tabular-nums text-slate-900">
                      {formatCurrency(unitProfit, currencySymbol)}
                    </strong>
                  </span>
                </div>
                <span className="font-semibold text-emerald-700 tabular-nums">
                  Potential Margin: {formatCurrency(totalMargin, currencySymbol)}
                </span>
              </div>
            </div>
          )}

          {/* TAB 3: HISTORY (ACCOUNTABILITY TIMELINE) */}
          {activeTab === 'history' && (
            <div className="space-y-4">
              {/* Period Filter */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-700">
                  Activity Period
                </span>
                <div className="inline-flex rounded-lg bg-slate-100 p-0.5 border border-slate-200">
                  {(
                    [
                      { id: 'all', label: 'All Time' },
                      { id: 'today', label: 'Today' },
                      { id: '7d', label: '7 Days' },
                      { id: '30d', label: '30 Days' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setHistoryPeriod(opt.id)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors cursor-pointer ${
                        historyPeriod === opt.id
                          ? 'bg-emerald-600 text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* 3 Clickable Summary Filter Cards */}
              <div className="grid grid-cols-3 gap-2 text-xs">
                <button
                  type="button"
                  aria-pressed={historyCategory === 'sold'}
                  onClick={() =>
                    setHistoryCategory((prev) =>
                      prev === 'sold' ? 'all' : 'sold'
                    )
                  }
                  className={`p-2.5 rounded-xl bg-indigo-50 border text-left transition-all cursor-pointer ${
                    historyCategory === 'sold'
                      ? 'border-indigo-400 ring-2 ring-indigo-500'
                      : 'border-indigo-200 hover:border-indigo-300'
                  }`}
                >
                  <span className="text-[10px] font-semibold uppercase text-indigo-700 block">
                    Total Sold
                  </span>
                  <p className="text-sm font-bold tabular-nums text-indigo-900 mt-0.5">
                    {history.unitsSold}
                  </p>
                  <span className="text-[10px] text-indigo-700 tabular-nums truncate block">
                    {formatCurrency(history.totalSalesValue, currencySymbol)}
                  </span>
                </button>

                <button
                  type="button"
                  aria-pressed={historyCategory === 'restocked'}
                  onClick={() =>
                    setHistoryCategory((prev) =>
                      prev === 'restocked' ? 'all' : 'restocked'
                    )
                  }
                  className={`p-2.5 rounded-xl bg-emerald-50 border text-left transition-all cursor-pointer ${
                    historyCategory === 'restocked'
                      ? 'border-emerald-400 ring-2 ring-emerald-500'
                      : 'border-emerald-200 hover:border-emerald-300'
                  }`}
                >
                  <span className="text-[10px] font-semibold uppercase text-emerald-700 block">
                    Added / Restocked
                  </span>
                  <p className="text-sm font-bold tabular-nums text-emerald-900 mt-0.5">
                    +{history.unitsRestocked}
                  </p>
                  <span className="text-[10px] text-emerald-700 block truncate">
                    {formatUnitPlural(product.unit, history.unitsRestocked)} in
                  </span>
                </button>

                <button
                  type="button"
                  aria-pressed={historyCategory === 'damaged'}
                  onClick={() =>
                    setHistoryCategory((prev) =>
                      prev === 'damaged' ? 'all' : 'damaged'
                    )
                  }
                  className={`p-2.5 rounded-xl bg-rose-50 border text-left transition-all cursor-pointer ${
                    historyCategory === 'damaged'
                      ? 'border-rose-400 ring-2 ring-rose-500'
                      : 'border-rose-200 hover:border-rose-300'
                  }`}
                >
                  <span className="text-[10px] font-semibold uppercase text-rose-700 block">
                    Damaged / Lost
                  </span>
                  <p className="text-sm font-bold tabular-nums text-rose-900 mt-0.5">
                    -{history.unitsDamaged}
                  </p>
                  <span className="text-[10px] text-rose-700 tabular-nums truncate block">
                    {formatCurrency(history.damagedValue, currencySymbol)}
                  </span>
                </button>
              </div>

              {/* Active Category Filter Indicator */}
              {historyCategory !== 'all' && (
                <div className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg bg-slate-100 border border-slate-200 text-xs">
                  <span className="font-medium text-slate-700">
                    Showing:{' '}
                    <strong className="text-slate-900">
                      {historyCategory === 'sold'
                        ? 'Total Sold'
                        : historyCategory === 'restocked'
                        ? 'Added / Restocked'
                        : 'Damaged / Lost'}
                    </strong>{' '}
                    ({filteredEvents.length})
                  </span>
                  <button
                    type="button"
                    onClick={() => setHistoryCategory('all')}
                    className="text-emerald-700 hover:text-emerald-900 font-semibold cursor-pointer"
                  >
                    Show All
                  </button>
                </div>
              )}

              {/* Timeline List */}
              {pagedEvents.length === 0 ? (
                <div className="p-8 rounded-xl border border-dashed border-slate-200 text-center">
                  <History className="w-7 h-7 text-slate-300 mx-auto mb-2" />
                  <p className="text-xs font-semibold text-slate-700">
                    {historyCategory === 'all'
                      ? 'No activity recorded for this period.'
                      : 'No matching entries for this filter.'}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {historyCategory === 'all'
                      ? 'Switch to "All Time" to inspect full product history.'
                      : 'Clear the filter to view all product activity.'}
                  </p>
                  {historyCategory !== 'all' && (
                    <button
                      type="button"
                      onClick={() => setHistoryCategory('all')}
                      className="mt-3 px-3 py-1.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                    >
                      Show All
                    </button>
                  )}
                </div>
              ) : (
                <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white overflow-hidden">
                  {pagedEvents.map((ev) => (
                    <div
                      key={ev.id}
                      className="p-3 flex items-start gap-3 hover:bg-slate-50/70 transition-colors"
                    >
                      {renderEventIcon(ev.kind)}
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-start justify-between gap-2">
                          <p className="text-xs font-bold text-slate-900 leading-snug">
                            {ev.title}
                          </p>
                          {ev.amount !== undefined && (
                            <span className="text-xs font-bold tabular-nums text-emerald-700 shrink-0">
                              {formatCurrency(ev.amount, currencySymbol)}
                            </span>
                          )}
                        </div>
                        {ev.subtitle && (
                          <p className="text-[11px] text-slate-600 leading-snug break-words">
                            {ev.subtitle}
                          </p>
                        )}
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-[10px]">
                          <span className="text-slate-500 tabular-nums">
                            {ev.timestamp}
                          </span>
                          <span className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded bg-slate-100 text-slate-700 font-semibold border border-slate-200">
                            <UserIcon className="w-2.5 h-2.5 text-slate-500" />
                            By: {ev.performedByName}
                          </span>
                          {ev.resultingQuantity !== undefined && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-800 font-semibold border border-emerald-200 tabular-nums">
                              Total: {ev.resultingQuantity}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Simple Pagination */}
              {totalPages > 1 && (
                <div className="flex items-center justify-between text-xs pt-1">
                  <span className="text-slate-500">
                    Page {currentPage} of {totalPages} ({filteredEvents.length}{' '}
                    events)
                  </span>
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      disabled={currentPage <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                      className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                      aria-label="Previous history page"
                    >
                      <ChevronLeft className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={currentPage >= totalPages}
                      onClick={() =>
                        setPage((p) => Math.min(totalPages, p + 1))
                      }
                      className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 cursor-pointer"
                      aria-label="Next history page"
                    >
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Sticky Footer Quick Actions */}
        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onEdit(product)}
            className="flex-1 py-2 px-3 rounded-lg bg-white hover:bg-slate-100 text-slate-800 border border-slate-200 text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            <Edit3 className="w-3.5 h-3.5" />
            <span>Edit Product</span>
          </button>
          <button
            type="button"
            onClick={() => onAdjustStock(product)}
            className="flex-1 py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
          >
            <ArrowUpDown className="w-3.5 h-3.5" />
            <span>Adjust Stock</span>
          </button>
          {onDelete && (
            <button
              type="button"
              onClick={() => onDelete(product)}
              title={`Delete ${product.name}`}
              aria-label={`Delete ${product.name}`}
              className="py-2 px-3 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 text-xs font-semibold flex items-center justify-center cursor-pointer transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </aside>
    </div>
  );
};
