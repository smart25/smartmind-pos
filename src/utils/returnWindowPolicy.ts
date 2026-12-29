import type { User } from '../types/pos';
import { extractSaleDateYmd, getTodayYmd } from './posCalculations';

export const RETURN_WINDOW_PRESETS: readonly number[] = [0, 3, 7, 14, 30];

export interface ReturnWindowEvaluation {
  hasLimit: boolean;
  isExpired: boolean;
  daysElapsed: number;
  returnWindowDays: number | null;
  saleDateYmd: string;
  todayYmd: string;
  statusLabel: string;
}

function parseYmdUtcMs(ymd: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(ymd.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!Number.isFinite(year) || !Number.isFinite(month) || !Number.isFinite(day)) {
    return null;
  }
  return Date.UTC(year, month - 1, day);
}

/**
 * Evaluates whether a sale receipt is still within the shop's configured return window.
 * Uses UTC day math so DST or local timezone shifts never distort elapsed days.
 */
export function evaluateReceiptReturnWindow(
  saleCreatedAt: string,
  returnWindowDays: number | null | undefined,
  todayYmdOverride?: string
): ReturnWindowEvaluation {
  const todayYmd = todayYmdOverride || getTodayYmd();
  const saleDateYmd = extractSaleDateYmd(saleCreatedAt);
  const todayUtc = parseYmdUtcMs(todayYmd);
  const saleUtc = saleDateYmd ? parseYmdUtcMs(saleDateYmd) : null;

  const daysElapsed =
    todayUtc !== null && saleUtc !== null
      ? Math.max(0, Math.floor((todayUtc - saleUtc) / 86400000))
      : 0;

  if (
    returnWindowDays === null ||
    returnWindowDays === undefined ||
    !Number.isFinite(returnWindowDays) ||
    returnWindowDays < 0
  ) {
    return {
      hasLimit: false,
      isExpired: false,
      daysElapsed,
      returnWindowDays: null,
      saleDateYmd,
      todayYmd,
      statusLabel: 'No return time limit',
    };
  }

  const limit = Math.floor(returnWindowDays);
  const isExpired = daysElapsed > limit;
  const windowLabel = limit === 0 ? 'same-day' : `${limit}-day`;
  const agoLabel =
    daysElapsed === 0
      ? 'today'
      : `${daysElapsed} day${daysElapsed === 1 ? '' : 's'} ago`;

  return {
    hasLimit: true,
    isExpired,
    daysElapsed,
    returnWindowDays: limit,
    saleDateYmd,
    todayYmd,
    statusLabel: isExpired
      ? `Purchased ${daysElapsed} day${daysElapsed === 1 ? '' : 's'} ago — exceeds this shop's ${windowLabel} return window.`
      : `Purchased ${agoLabel} · Within ${windowLabel} return window.`,
  };
}

/**
 * Only Business Owners (and Platform Admins) can authorize a return past the shop's window.
 */
export function canOverrideExpiredReturnWindow(
  user?: Pick<User, 'role'> | null
): boolean {
  return user?.role === 'business_owner' || user?.role === 'platform_admin';
}

/**
 * Formats the optional receipt footer notice describing the shop's return window.
 * Returns null if disabled or if the shop has no return time limit.
 */
export function formatReturnPolicyReceiptNote(
  returnWindowDays: number | null | undefined,
  printEnabled?: boolean
): string | null {
  if (printEnabled === false) return null;
  if (
    returnWindowDays === null ||
    returnWindowDays === undefined ||
    !Number.isFinite(returnWindowDays) ||
    returnWindowDays < 0
  ) {
    return null;
  }
  const limit = Math.floor(returnWindowDays);
  if (limit === 0) {
    return 'Returns accepted same day only with original receipt.';
  }
  if (limit === 1) {
    return 'Returns accepted within 1 day with original receipt.';
  }
  return `Returns accepted within ${limit} days with original receipt.`;
}
