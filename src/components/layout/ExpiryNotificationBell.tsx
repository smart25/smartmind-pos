import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
  Bell,
  AlertCircle,
  AlertTriangle,
  Clock,
  CalendarClock,
  Check,
  CheckCheck,
  ChevronRight,
  BellRing,
  Info,
} from 'lucide-react';
import {
  ExpiryAlertMilestone,
  ExpiryNotificationItem,
  countExpiryAlerts,
} from '../../utils/expiryNotifications';
import { formatExpiryDisplayDate } from '../../pages/ExpiringProductsPage';

interface ExpiryNotificationBellProps {
  alerts: ExpiryNotificationItem[];
  readKeys: Set<string>;
  onMarkRead: (key: string) => void;
  onMarkAllRead: () => void;
  canAccessExpiringProducts: boolean;
  onOpenExpiringProducts: (filter?: ExpiryAlertMilestone | 'all') => void;
  shopName: string;
}

export const ExpiryNotificationBell: React.FC<ExpiryNotificationBellProps> = ({
  alerts,
  readKeys,
  onMarkRead,
  onMarkAllRead,
  canAccessExpiringProducts,
  onOpenExpiringProducts,
  shopName,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [selectedTab, setSelectedTab] = useState<'all' | ExpiryAlertMilestone>('all');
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

  const counts = useMemo(() => countExpiryAlerts(alerts), [alerts]);
  const unreadCount = useMemo(
    () => alerts.filter((a) => !readKeys.has(a.key)).length,
    [alerts, readKeys]
  );

  const visibleAlerts = useMemo(() => {
    if (selectedTab === 'all') return alerts;
    return alerts.filter((a) => a.milestone === selectedTab);
  }, [alerts, selectedTab]);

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

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-label={`Product expiry notifications (${unreadCount} unread)`}
        title={
          unreadCount > 0
            ? `${unreadCount} unread expiry alert${unreadCount === 1 ? '' : 's'}`
            : counts.total > 0
            ? `${counts.total} expiring/expired item${counts.total === 1 ? '' : 's'}`
            : 'No expiry notifications'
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
        ) : counts.expired > 0 ? (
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
                  Product Expiry Alerts
                </h3>
                {unreadCount > 0 && (
                  <span className="px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-rose-100 text-rose-700">
                    {unreadCount} new
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-500 truncate">
                {shopName} · 30d / 14d / 7d & Expired tracking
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
          {!canAccessExpiringProducts && alerts.length > 0 && (
            <div className="px-3.5 py-2 bg-amber-50 border-b border-amber-200/80 flex items-start gap-2 text-[11px] text-amber-900">
              <Info className="w-3.5 h-3.5 text-amber-600 shrink-0 mt-0.5" />
              <span>
                Please alert your <strong>Shop Manager</strong> or{' '}
                <strong>Business Owner</strong> about expired or soon-to-expire stock below.
              </span>
            </div>
          )}

          {/* Filter Pills */}
          {alerts.length > 0 && (
            <div className="px-3 py-2 border-b border-slate-100 flex items-center gap-1.5 overflow-x-auto">
              {[
                { id: 'all' as const, label: 'All', count: counts.total },
                { id: 'expired' as const, label: 'Expired', count: counts.expired },
                { id: 'in_7_days' as const, label: '7d', count: counts.in7Days },
                { id: 'in_8_14_days' as const, label: '14d', count: counts.in14Days },
                { id: 'in_30_days' as const, label: '30d', count: counts.in30Days },
              ]
                .filter((tab) => tab.id === 'all' || tab.count > 0)
                .map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setSelectedTab(tab.id)}
                    className={`px-2 py-1 rounded-md text-[11px] font-semibold whitespace-nowrap transition-colors ${
                      selectedTab === tab.id
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                    }`}
                  >
                    {tab.label} ({tab.count})
                  </button>
                ))}
            </div>
          )}

          {/* Alert List */}
          <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
            {visibleAlerts.length === 0 ? (
              <div className="px-4 py-8 text-center">
                <Bell className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                <p className="text-sm font-semibold text-slate-700">
                  All clear!
                </p>
                <p className="text-xs text-slate-500 mt-0.5">
                  No in-stock products are expiring within the next 30 days.
                </p>
              </div>
            ) : (
              visibleAlerts.map((alert) => {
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
              })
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

            {canAccessExpiringProducts && (
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  onOpenExpiringProducts(selectedTab);
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700 hover:text-emerald-800"
              >
                Expiring Products
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
