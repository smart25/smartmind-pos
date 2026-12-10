import type { Product } from '../types/pos';

export type ExpiryAlertMilestone =
  | 'expired'
  | 'in_7_days'
  | 'in_8_14_days'
  | 'in_30_days';

export interface ExpiryNotificationItem {
  /** Unique per product + expiryDate + milestone so each 30/14/7/expired threshold triggers once */
  key: string;
  productId: string;
  productName: string;
  sku: string;
  stock: number;
  unit: string;
  expiryDate: string;
  daysLeft: number;
  milestone: ExpiryAlertMilestone;
  milestoneLabel: string;
  urgency: 'critical' | 'urgent' | 'warning' | 'info';
}

export interface ExpiryAlertCounts {
  expired: number;
  in7Days: number;
  in14Days: number;
  in30Days: number;
  total: number;
}

/**
 * Calculates calendar days between an expiry date (YYYY-MM-DD) and today (YYYY-MM-DD).
 * Negative = already expired, 0 = expires today, positive = days remaining.
 */
export function getDaysUntilExpiryYmd(
  expiryDateStr: string,
  todayYmd: string
): number {
  if (!expiryDateStr) return 9999;
  const expParts = expiryDateStr.split('-').map(Number);
  const todayParts = todayYmd.split('-').map(Number);
  if (
    expParts.length < 3 ||
    todayParts.length < 3 ||
    expParts.some((n) => Number.isNaN(n)) ||
    todayParts.some((n) => Number.isNaN(n))
  ) {
    return 9999;
  }

  const expUtc = Date.UTC(expParts[0], expParts[1] - 1, expParts[2]);
  const todayUtc = Date.UTC(todayParts[0], todayParts[1] - 1, todayParts[2]);
  return Math.round((expUtc - todayUtc) / (1000 * 60 * 60 * 24));
}

/**
 * Maps days remaining to the 30-day, 14-day, 7-day, or Expired notification milestone.
 * Returns null if more than 30 days remain.
 */
export function getExpiryMilestone(
  daysLeft: number
): {
  milestone: ExpiryAlertMilestone;
  milestoneLabel: string;
  urgency: ExpiryNotificationItem['urgency'];
} | null {
  if (daysLeft <= 0) {
    return {
      milestone: 'expired',
      milestoneLabel: daysLeft === 0 ? 'Expires Today' : 'Expired',
      urgency: 'critical',
    };
  }
  if (daysLeft <= 7) {
    return {
      milestone: 'in_7_days',
      milestoneLabel: '7-Day Alert',
      urgency: 'urgent',
    };
  }
  if (daysLeft <= 14) {
    return {
      milestone: 'in_8_14_days',
      milestoneLabel: '14-Day Alert',
      urgency: 'warning',
    };
  }
  if (daysLeft <= 30) {
    return {
      milestone: 'in_30_days',
      milestoneLabel: '30-Day Notice',
      urgency: 'info',
    };
  }
  return null;
}

/**
 * Builds the sorted list of active expiry notifications for a shop's products.
 * Only includes active products with stock > 0 and expiryDate within 30 days (or already expired).
 */
export function buildExpiryNotifications(
  products: Product[],
  todayYmd: string
): ExpiryNotificationItem[] {
  const alerts: ExpiryNotificationItem[] = [];

  for (const product of products) {
    if (!product || product.isActive === false) continue;
    if (!product.hasExpiry || !product.expiryDate) continue;
    if ((product.stockQuantity ?? 0) <= 0) continue;

    const daysLeft = getDaysUntilExpiryYmd(product.expiryDate, todayYmd);
    const meta = getExpiryMilestone(daysLeft);
    if (!meta) continue;

    alerts.push({
      key: `${product.id}::${product.expiryDate}::${meta.milestone}`,
      productId: product.id,
      productName: product.name,
      sku: product.sku || '',
      stock: product.stockQuantity,
      unit: product.unit || 'pcs',
      expiryDate: product.expiryDate,
      daysLeft,
      milestone: meta.milestone,
      milestoneLabel: meta.milestoneLabel,
      urgency: meta.urgency,
    });
  }

  return alerts.sort((a, b) => {
    if (a.daysLeft !== b.daysLeft) return a.daysLeft - b.daysLeft;
    return a.productName.localeCompare(b.productName);
  });
}

export function countExpiryAlerts(
  alerts: ExpiryNotificationItem[]
): ExpiryAlertCounts {
  let expired = 0;
  let in7Days = 0;
  let in14Days = 0;
  let in30Days = 0;

  for (const alert of alerts) {
    if (alert.milestone === 'expired') expired += 1;
    else if (alert.milestone === 'in_7_days') in7Days += 1;
    else if (alert.milestone === 'in_8_14_days') in14Days += 1;
    else if (alert.milestone === 'in_30_days') in30Days += 1;
  }

  return {
    expired,
    in7Days,
    in14Days,
    in30Days,
    total: alerts.length,
  };
}

/**
 * Produces a concise human-readable title + body for grouped toast and native OS notifications.
 */
export function summarizeExpiryAlerts(
  alerts: ExpiryNotificationItem[],
  shopName?: string
): { title: string; body: string; counts: ExpiryAlertCounts } {
  const counts = countExpiryAlerts(alerts);
  const parts: string[] = [];
  if (counts.expired > 0) parts.push(`${counts.expired} expired`);
  if (counts.in7Days > 0) parts.push(`${counts.in7Days} expiring in ≤7 days`);
  if (counts.in14Days > 0) parts.push(`${counts.in14Days} in 8–14 days`);
  if (counts.in30Days > 0) parts.push(`${counts.in30Days} in 15–30 days`);

  const title =
    counts.expired > 0
      ? `Expired Product Alert${shopName ? ` · ${shopName}` : ''}`
      : counts.in7Days > 0
      ? `Urgent 7-Day Expiry Alert${shopName ? ` · ${shopName}` : ''}`
      : `Product Expiry Notice${shopName ? ` · ${shopName}` : ''}`;

  const topNames = alerts
    .slice(0, 3)
    .map((a) => a.productName)
    .join(', ');
  const extraCount = alerts.length > 3 ? ` +${alerts.length - 3} more` : '';

  const body =
    parts.length > 0
      ? `${parts.join(', ')}. ${topNames}${extraCount}`
      : 'No expiring products.';

  return { title, body, counts };
}

/**
 * Removes saved keys that are no longer active (e.g., product sold out or expiry date updated).
 */
export function pruneStaleAlertKeys(
  savedKeys: Set<string>,
  activeAlerts: ExpiryNotificationItem[]
): Set<string> {
  const activeKeySet = new Set(activeAlerts.map((a) => a.key));
  const next = new Set<string>();
  for (const key of savedKeys) {
    if (activeKeySet.has(key)) next.add(key);
  }
  return next;
}

const READ_STORAGE_PREFIX = 'smartmind_expiry_read_v1';
const NOTIFIED_STORAGE_PREFIX = 'smartmind_expiry_notified_v1';

function buildStorageKey(prefix: string, userId: string, shopId: string): string {
  return `${prefix}::${userId}::${shopId}`;
}

export function loadSavedAlertKeys(
  kind: 'read' | 'notified',
  userId: string,
  shopId: string
): Set<string> {
  if (typeof window === 'undefined' || !userId || !shopId) return new Set();
  try {
    const raw = window.localStorage.getItem(
      buildStorageKey(
        kind === 'read' ? READ_STORAGE_PREFIX : NOTIFIED_STORAGE_PREFIX,
        userId,
        shopId
      )
    );
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((v) => typeof v === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

export function saveAlertKeys(
  kind: 'read' | 'notified',
  userId: string,
  shopId: string,
  keys: Set<string>
): void {
  if (typeof window === 'undefined' || !userId || !shopId) return;
  try {
    window.localStorage.setItem(
      buildStorageKey(
        kind === 'read' ? READ_STORAGE_PREFIX : NOTIFIED_STORAGE_PREFIX,
        userId,
        shopId
      ),
      JSON.stringify(Array.from(keys))
    );
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Triggers a native desktop (Electron) or browser Notification if permitted.
 */
export async function triggerNativeExpiryNotification(
  title: string,
  body: string
): Promise<boolean> {
  if (typeof window === 'undefined') return false;

  // 1. Native Windows / macOS Electron notification
  const desktopApi = window.smartmindDesktopApi;
  if (desktopApi?.showSystemNotification) {
    try {
      const res = await desktopApi.showSystemNotification({ title, body });
      return Boolean(res?.shown);
    } catch {
      return false;
    }
  }

  // 2. Web / PWA Notification API (only when already granted)
  if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
    try {
      new Notification(title, {
        body,
        icon: '/pwa-192x192.png',
        tag: 'smartmind-expiry-alert',
      });
      return true;
    } catch {
      return false;
    }
  }

  return false;
}
