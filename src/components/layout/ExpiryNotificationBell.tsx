import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Bell,
  AlertCircle,
  AlertTriangle,
  Clock,
  CalendarClock,
  Package,
  Check,
  CheckCheck,
  ChevronRight,
  BellRing,
  Info,
  BookOpen,
} from 'lucide-react';
import {
  DebtDueNotificationItem,
  ExpiryAlertMilestone,
  ExpiryNotificationItem,
  LowStockNotificationItem,
  StockAlertMilestone,
  countDebtDueAlerts,
  countExpiryAlerts,
  countLowStockAlerts,
} from '../../utils/expiryNotifications';
import { formatExpiryDisplayDate } from '../../pages/ExpiringProductsPage';
import { formatCurrency } from '../../utils/posCalculations';

interface ExpiryNotificationBellProps {
  alerts: ExpiryNotificationItem[];
  lowStockAlerts?: LowStockNotificationItem[];
  debtDueAlerts?: DebtDueNotificationItem[];
  readKeys: Set<string>;
  onMarkRead: (key: string) => void;
  onMarkAllRead: () => void;
  canAccessExpiringProducts: boolean;
  canAccessInventory?: boolean;
  canAccessDebtBook?: boolean;
  onOpenExpiringProducts: (filter?: ExpiryAlertMilestone | 'all') => void;
  onOpenLowStockInventory?: (filter?: StockAlertMilestone | 'all', productName?: string) => void;
  onOpenDebtBook?: () => void;
  currencySymbol?: string;
  shopName: string;
}

export const ExpiryNotificationBell: React.FC<ExpiryNotificationBellProps> = ({
  alerts,
  lowStockAlerts = [],
  debtDueAlerts = [],
  readKeys,
  onMarkRead,
  onMarkAllRead,
  canAccessExpiringProducts,
  canAccessInventory = canAccessExpiringProducts,
  canAccessDebtBook = false,
  onOpenExpiringProducts,
  onOpenLowStockInventory,
  onOpenDebtBook,
  currencySymbol = '₦',
  shopName,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [sectionTab, setSectionTab] = useState<'all' | 'expiry' | 'low_stock' | 'debt_due'>('all');
  const [selectedExpiryTab, setSelectedExpiryTab] = useState<'all' | ExpiryAlertMilestone>('all');
  const [browserPermission, setBrowserPermission] = useState<string>(() => {
    if (typeof window === 'undefined') return 'unsupported';
    if (window.smartmindDesktopApi?.showSystemNotification) return 'electron';
    if (typeof Notification === 'undefined') return 'unsupported';
    return Notification.permission;
  });

  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const expiryCounts = useMemo(() => countExpiryAlerts(alerts), [alerts]);
  const stockCounts = useMemo(() => countLowStockAlerts(lowStockAlerts), [lowStockAlerts]);
  const debtCounts = useMemo(() => countDebtDueAlerts(debtDueAlerts), [debtDueAlerts]);
  const totalAlertCount = expiryCounts.total + stockCounts.total + debtCounts.total;

  const unreadExpiryCount = useMemo(
    () => alerts.filter((a) => !readKeys.has(a.key)).length,
    [alerts, readKeys]
  );
  const unreadStockCount = useMemo(
    () => lowStockAlerts.filter((a) => !readKeys.has(a.key)).length,
    [lowStockAlerts, readKeys]
  );
  const unreadDebtCount = useMemo(
    () => debtDueAlerts.filter((a) => !readKeys.has(a.key)).length,
    [debtDueAlerts, readKeys]
  );
  const unreadCount = unreadExpiryCount + unreadStockCount + unreadDebtCount;

  const visibleExpiryAlerts = useMemo(() => {
    if (sectionTab === 'low_stock' || sectionTab === 'debt_due') return [];
    if (selectedExpiryTab === 'all') return alerts;
    return alerts.filter((a) => a.milestone === selectedExpiryTab);
  }, [alerts, sectionTab, selectedExpiryTab]);

  const visibleStockAlerts = useMemo(() => {
    if (sectionTab === 'expiry' || sectionTab === 'debt_due') return [];
    return lowStockAlerts;
  }, [lowStockAlerts, sectionTab]);

  const visibleDebtAlerts = useMemo(() => {
    if (sectionTab === 'expiry' || sectionTab === 'low_stock') return [];
    return debtDueAlerts;
  }, [debtDueAlerts, sectionTab]);

  const handleRequestBrowserPermission = async () => {
    if (typeof Notification === 'undefined') return;
    try {
      const result = await Notification.requestPermission();
      setBrowserPermission(result);
    } catch {
      // Ignore permission request errors
    }
  };

  const renderUrgencyIcon = (urgency: ExpiryNotificationItem['urgency']) => {
    switch (urgency) {
      case 'critical':
        return <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />;
      case 'urgent':
        return <AlertTriangle className="w-4 h-4 text-orange-600 shrink-0" />;
      case 'warning':
        return <Clock className="w-4 h-4 text-amber-600 shrink-0" />;
      default:
        return <CalendarClock className="w-4 h-4 text-sky-600 shrink-0" />;
    }
  };

  const getBadgeStyle = (urgency: ExpiryNotificationItem['urgency']) => {
    switch (urgency) {
      case 'critical':
        return 'bg-rose-100 text-rose-800 border-rose-200';
      case 'urgent':
        return 'bg-orange-100 text-orange-800 border-orange-200';
      case 'warning':
        return 'bg-amber-100 text-amber-800 border-amber-200';
      default:
        return 'bg-sky-100 text-sky-800 border-sky-200';
    }
  };

  const formatDaysLabel = (daysLeft: number) => {
    if (daysLeft < 0) {
      const abs = Math.abs(daysLeft);
      return `Expired ${abs}d ago`;
    }
    if (daysLeft === 0) return 'Expires today';
    if (daysLeft === 1) return '1 day left';
    return `${daysLeft} days left`;
  };

  const hasCriticalRemaining = expiryCounts.expired > 0 || stockCounts.outOfStock > 0;

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label={`Shop stock and expiry notifications (${unreadCount} unread)`}
        title={
          unreadCount > 0
            ? `${unreadCount} unread shop alert${unreadCount === 1 ? '' : 's'}`
            : totalAlertCount > 0
            ? `${totalAlertCount} active stock/expiry alert${totalAlertCount === 1 ? '' : 's'}`
            : 'No stock or expiry notifications'
        }
        className={`relative p-2 rounded-lg border transition-colors ${
          isOpen
            ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
            : unreadCount > 0
            ? 'bg-rose-50/70 border-rose-200 text-rose-700 hover:bg-rose-100/70'
            : 'bg-slate-50 border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-900'
        }`}
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 ? (
          <span className="absolute -top-1.5 -right-1.5 min-w-[18px] h-[18px] px-1 rounded-full bg-rose-600 text-white text-[10px] font-bold flex items-center justify-center shadow-sm ring-2 ring-white">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        ) : hasCriticalRemaining ? (
          <span
            className="absolute top-1 right-1 w-2 h-2 rounded-full bg-amber-500 ring-2 ring-white"
            aria-hidden="true"
          />
        ) : null}
      </button>

      {isOpen && (
        <div className="fixed sm:absolute right-2 sm:right-0 top-14 sm:top-full sm:mt-2 w-[calc(100vw-1rem)] sm:w-96 max-w-md bg-white rounded-xl border border-slate-200 shadow-xl z-50 overflow-hidden">
          {/* Header */}
          <div className="px-4 py-3 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-slate-900">
                  Shop Stock &amp; Expiry Alerts
                </h3>
                {unreadCount > 0 && (
                  <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-rose-100 text-rose-700">
                    {unreadCount} new
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 truncate">
                {shopName} · Low Stock &amp; 30d/14d/7d Expiry
              </p>
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={onMarkAllRead}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-800 px-2 py-1 rounded-md hover:bg-emerald-50 shrink-0"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                Mark all read
              </button>
            )}
          </div>

          {/* Read-only cashier awareness banner */}
          {!canAccessExpiringProducts && !canAccessInventory && totalAlertCount > 0 && (
            <div className="px-3.5 py-2 bg-amber-50 border-b border-amber-200/80 flex items-start gap-2 text-[11px] text-amber-900">
              <Info className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
              <span>
                Please alert your <strong>Shop Manager</strong> or{' '}
                <strong>Business Owner</strong> about low-stock or expiring items below.
              </span>
            </div>
          )}

          {/* Main Category Tabs: All / Low Stock / Expiry / Debt Due */}
          {totalAlertCount > 0 && (
            <div className="px-3 py-2 border-b border-slate-100 flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSectionTab('all')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                  sectionTab === 'all'
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                All ({totalAlertCount})
              </button>
              <button
                type="button"
                onClick={() => setSectionTab('low_stock')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                  sectionTab === 'low_stock'
                    ? 'bg-amber-600 text-white'
                    : 'bg-amber-50 text-amber-800 hover:bg-amber-100'
                }`}
              >
                Low Stock ({stockCounts.total})
              </button>
              <button
                type="button"
                onClick={() => setSectionTab('expiry')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                  sectionTab === 'expiry'
                    ? 'bg-rose-600 text-white'
                    : 'bg-rose-50 text-rose-800 hover:bg-rose-100'
                }`}
              >
                Expiry ({expiryCounts.total})
              </button>
              <button
                type="button"
                onClick={() => setSectionTab('debt_due')}
                className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                  sectionTab === 'debt_due'
                    ? 'bg-indigo-600 text-white'
                    : 'bg-indigo-50 text-indigo-800 hover:bg-indigo-100'
                }`}
              >
                Debt Due ({debtCounts.total})
              </button>
            </div>
          )}

          {/* Expiry Sub-Filter Pills (when viewing Expiry tab) */}
          {sectionTab === 'expiry' && expiryCounts.total > 0 && (
            <div className="px-3 py-1.5 bg-slate-50/70 border-b border-slate-100 flex items-center gap-1.5 overflow-x-auto">
              {[
                { id: 'all' as const, label: 'All', count: expiryCounts.total },
                { id: 'expired' as const, label: 'Expired', count: expiryCounts.expired },
                { id: 'in_7_days' as const, label: '7d', count: expiryCounts.in7Days },
                { id: 'in_8_14_days' as const, label: '14d', count: expiryCounts.in14Days },
                { id: 'in_30_days' as const, label: '30d', count: expiryCounts.in30Days },
              ]
                .filter((tab) => tab.id === 'all' || tab.count > 0)
                .map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSelectedExpiryTab(tab.id)}
                    className={`px-2 py-0.5 rounded text-[10px] font-semibold whitespace-nowrap transition-colors ${
                      selectedExpiryTab === tab.id
                        ? 'bg-slate-800 text-white'
                        : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-100'
                    }`}
                  >
                    {tab.label} ({tab.count})
                  </button>
                ))}
            </div>
          )}

          {/* Alert List */}
          <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
            {visibleStockAlerts.length === 0 &&
            visibleExpiryAlerts.length === 0 &&
            visibleDebtAlerts.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <Bell className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <p className="text-sm font-semibold text-slate-700">
                  All clear!
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  No low-stock, expiring products, or upcoming credit due dates.
                </p>
              </div>
            ) : (
              <>
                {/* Credit / Debt Due Reminders (within 3 days, today, or overdue) */}
                {visibleDebtAlerts.map((alert) => {
                  const isUnread = !readKeys.has(alert.key);
                  const isOverdue = alert.milestone === 'overdue';
                  return (
                    <div
                      key={alert.key}
                      onClick={() => {
                        if (isUnread) onMarkRead(alert.key);
                        if (canAccessDebtBook && onOpenDebtBook) {
                          setIsOpen(false);
                          onOpenDebtBook();
                        }
                      }}
                      className={`px-3.5 py-2.5 flex items-start gap-2.5 transition-colors ${
                        canAccessDebtBook ? 'cursor-pointer hover:bg-slate-50' : ''
                      } ${isUnread ? 'bg-indigo-50/45' : 'bg-white'}`}
                    >
                      <div className="mt-0.5">
                        <BookOpen
                          className={`w-4 h-4 shrink-0 ${
                            isOverdue ? 'text-rose-600' : 'text-indigo-600'
                          }`}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-bold text-slate-900 truncate">
                            {alert.customerName}
                          </p>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                              isOverdue
                                ? 'bg-rose-100 text-rose-800'
                                : alert.milestone === 'due_today'
                                ? 'bg-amber-100 text-amber-900'
                                : 'bg-indigo-100 text-indigo-800'
                            }`}
                          >
                            {alert.milestoneLabel}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 mt-0.5">
                          Owed: <strong>{formatCurrency(alert.balanceRemaining, currencySymbol)}</strong> · Due {alert.dueDate}
                        </p>
                      </div>
                      {isUnread && (
                        <button
                          type="button"
                          title="Mark as read"
                          onClick={(e) => {
                            e.stopPropagation();
                            onMarkRead(alert.key);
                          }}
                          className="p-1 rounded hover:bg-slate-200/70 text-slate-400 hover:text-slate-700"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
                {/* Low Stock / Out of Stock Rows */}
                {visibleStockAlerts.map((alert) => {
                  const isUnread = !readKeys.has(alert.key);
                  const isOut = alert.milestone === 'out_of_stock';
                  return (
                    <div
                      key={alert.key}
                      onClick={() => {
                        if (isUnread) onMarkRead(alert.key);
                        if (canAccessInventory && onOpenLowStockInventory) {
                          setIsOpen(false);
                          onOpenLowStockInventory(alert.milestone, alert.productName);
                        }
                      }}
                      className={`px-3.5 py-2.5 flex items-start gap-2.5 transition-colors ${
                        canAccessInventory ? 'cursor-pointer hover:bg-slate-50' : ''
                      } ${isUnread ? 'bg-amber-50/45' : 'bg-white'}`}
                    >
                      <div className="mt-0.5">
                        <Package
                          className={`w-4 h-4 shrink-0 ${
                            isOut ? 'text-rose-600' : 'text-amber-600'
                          }`}
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-bold text-slate-900 truncate">
                            {alert.productName}
                          </p>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold border whitespace-nowrap ${
                              isOut
                                ? 'bg-rose-100 text-rose-800 border-rose-200'
                                : 'bg-amber-100 text-amber-800 border-amber-200'
                            }`}
                          >
                            {isOut ? 'Out of Stock' : 'Low Stock'}
                          </span>
                        </div>
                        <div className="mt-1 flex items-center flex-wrap gap-x-2.5 gap-y-0.5 text-[11px] text-slate-500">
                          <span>
                            In Stock:{' '}
                            <strong
                              className={isOut ? 'text-rose-700' : 'text-amber-800'}
                            >
                              {alert.stock} {alert.unit}
                            </strong>
                          </span>
                          <span>·</span>
                          <span>Reorder Level: {alert.reorderLevel}</span>
                        </div>
                      </div>
                      {isUnread && (
                        <button
                          type="button"
                          title="Mark as read"
                          aria-label={`Mark ${alert.productName} low stock alert as read`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onMarkRead(alert.key);
                          }}
                          className="p-1 rounded-md text-slate-400 hover:text-emerald-700 hover:bg-emerald-50 shrink-0"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}

                {/* Expiry Rows */}
                {visibleExpiryAlerts.map((alert) => {
                  const isUnread = !readKeys.has(alert.key);
                  return (
                    <div
                      key={alert.key}
                      onClick={() => {
                        if (isUnread) onMarkRead(alert.key);
                        if (canAccessExpiringProducts) {
                          setIsOpen(false);
                          onOpenExpiringProducts(alert.milestone);
                        }
                      }}
                      className={`px-3.5 py-2.5 flex items-start gap-2.5 transition-colors ${
                        canAccessExpiringProducts ? 'cursor-pointer hover:bg-slate-50' : ''
                      } ${isUnread ? 'bg-rose-50/35' : 'bg-white'}`}
                    >
                      <div className="mt-0.5">{renderUrgencyIcon(alert.urgency)}</div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="text-xs font-bold text-slate-900 truncate">
                            {alert.productName}
                          </p>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold border whitespace-nowrap ${getBadgeStyle(
                              alert.urgency
                            )}`}
                          >
                            {formatDaysLabel(alert.daysLeft)}
                          </span>
                        </div>
                        <div className="mt-1 flex items-center flex-wrap gap-x-2.5 gap-y-0.5 text-[11px] text-slate-500">
                          <span>
                            Stock:{' '}
                            <strong className="text-slate-700">
                              {alert.stock} {alert.unit}
                            </strong>
                          </span>
                          <span>·</span>
                          <span>Exp: {formatExpiryDisplayDate(alert.expiryDate)}</span>
                        </div>
                      </div>
                      {isUnread && (
                        <button
                          type="button"
                          title="Mark as read"
                          aria-label={`Mark ${alert.productName} alert as read`}
                          onClick={(e) => {
                            e.stopPropagation();
                            onMarkRead(alert.key);
                          }}
                          className="p-1 rounded-md text-slate-400 hover:text-emerald-700 hover:bg-emerald-50 shrink-0"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  );
                })}
              </>
            )}
          </div>

          {/* Footer */}
          <div className="px-3.5 py-2.5 bg-slate-50 border-t border-slate-200 flex items-center justify-between gap-2">
            {browserPermission === 'default' ? (
              <button
                type="button"
                onClick={handleRequestBrowserPermission}
                className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-indigo-700 hover:text-indigo-800"
              >
                <BellRing className="w-3.5 h-3.5" />
                Enable Desktop Pop-ups
              </button>
            ) : (
              <span className="text-[11px] text-slate-500">
                {browserPermission === 'electron' || browserPermission === 'granted'
                  ? 'Desktop alerts active'
                  : 'In-app alerts active'}
              </span>
            )}

            <div className="flex items-center gap-2.5">
              {canAccessDebtBook && sectionTab === 'debt_due' && onOpenDebtBook && (
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    onOpenDebtBook();
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800"
                >
                  Debt Book
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              )}
              {canAccessInventory && sectionTab === 'low_stock' && onOpenLowStockInventory && (
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    onOpenLowStockInventory('all');
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800"
                >
                  Inventory
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              )}
              {canAccessExpiringProducts && sectionTab !== 'low_stock' && sectionTab !== 'debt_due' && (
                <button
                  type="button"
                  onClick={() => {
                    setIsOpen(false);
                    onOpenExpiringProducts(selectedExpiryTab);
                  }}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800"
                >
                  Expiring Products
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
