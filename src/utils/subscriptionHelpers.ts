import {
  Business,
  BusinessSubscription,
  PlatformBillingSettings,
  SubscriptionBillingCycle,
  SubscriptionTier,
} from '../types/pos';

export const DEFAULT_PLATFORM_BILLING_SETTINGS: PlatformBillingSettings = {
  bankName: 'UBA',
  accountNumber: '2056318357',
  accountName: 'Nwokolo Smart',
  whatsappPhone: '08060623279',
  renewalInstructions:
    'Transfer your subscription renewal fee to the bank account above and send your payment receipt on WhatsApp for instant activation.',
};

export interface SubscriptionPlanPreset {
  tier: SubscriptionTier;
  label: string;
  maxShops: number;
  maxUsers: number;
  monthlyFeeNaira: number;
  quarterlyFeeNaira: number;
  annualFeeNaira: number;
}

export const SUBSCRIPTION_PLAN_PRESETS: Record<
  'starter' | 'professional' | 'enterprise',
  SubscriptionPlanPreset
> = {
  starter: {
    tier: 'starter',
    label: 'Starter (1 Shop)',
    maxShops: 1,
    maxUsers: 5,
    monthlyFeeNaira: 15000,
    quarterlyFeeNaira: 45000,
    annualFeeNaira: 150000,
  },
  professional: {
    tier: 'professional',
    label: 'Professional (Up to 3 Shops)',
    maxShops: 3,
    maxUsers: 15,
    monthlyFeeNaira: 35000,
    quarterlyFeeNaira: 100000,
    annualFeeNaira: 350000,
  },
  enterprise: {
    tier: 'enterprise',
    label: 'Enterprise (Up to 10 Shops)',
    maxShops: 10,
    maxUsers: 50,
    monthlyFeeNaira: 75000,
    quarterlyFeeNaira: 220000,
    annualFeeNaira: 750000,
  },
};

export const DEFAULT_TRIAL_DAYS = 14;
export const DEFAULT_GRACE_PERIOD_DAYS = 7;
export const RENEWAL_WARNING_DAYS = 14;

export function getTodayYmdUtc(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addDaysToYmd(ymd: string, days: number): string {
  const parts = ymd.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return getTodayYmdUtc();
  }
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  dt.setUTCDate(dt.getUTCDate() + Math.trunc(days));
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function addMonthsToYmd(ymd: string, months: number): string {
  const parts = ymd.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return getTodayYmdUtc();
  }
  const dt = new Date(Date.UTC(parts[0], parts[1] - 1, parts[2]));
  dt.setUTCMonth(dt.getUTCMonth() + Math.trunc(months));
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function diffDaysBetweenYmd(fromYmd: string, toYmd: string): number {
  const a = fromYmd.split('-').map(Number);
  const b = toYmd.split('-').map(Number);
  if (a.length !== 3 || b.length !== 3) return 0;
  const t1 = Date.UTC(a[0], a[1] - 1, a[2]);
  const t2 = Date.UTC(b[0], b[1] - 1, b[2]);
  return Math.round((t2 - t1) / 86_400_000);
}

export function getPresetFeeForCycle(
  tier: SubscriptionTier,
  cycle: SubscriptionBillingCycle
): number {
  const normalizedTier =
    tier === 'standard' ? 'starter' : tier;
  const preset =
    SUBSCRIPTION_PLAN_PRESETS[normalizedTier] || SUBSCRIPTION_PLAN_PRESETS.starter;
  if (cycle === 'trial') return 0;
  if (cycle === 'monthly') return preset.monthlyFeeNaira;
  if (cycle === 'quarterly') return preset.quarterlyFeeNaira;
  return preset.annualFeeNaira;
}

export function formatBillingCycleShort(cycle: SubscriptionBillingCycle): string {
  switch (cycle) {
    case 'trial':
      return '14-day trial';
    case 'monthly':
      return '/mo';
    case 'quarterly':
      return '/qtr';
    case 'annual':
      return '/yr';
    default:
      return '/qtr';
  }
}

export function formatBillingCycleLabel(cycle: SubscriptionBillingCycle): string {
  switch (cycle) {
    case 'trial':
      return 'Free Trial';
    case 'monthly':
      return 'Monthly';
    case 'quarterly':
      return 'Quarterly (3 Months)';
    case 'annual':
      return 'Annual (12 Months)';
    default:
      return 'Quarterly (3 Months)';
  }
}

export function buildDefaultSubscriptionForBusiness(
  business: Business,
  shopCount: number
): BusinessSubscription {
  const tier: 'starter' | 'professional' | 'enterprise' =
    shopCount >= 4 ? 'enterprise' : shopCount >= 2 ? 'professional' : 'starter';
  const preset = SUBSCRIPTION_PLAN_PRESETS[tier];
  return {
    businessId: business.id,
    businessName: business.name,
    tier,
    billingCycle: 'quarterly',
    status: business.status === 'suspended' ? 'suspended' : 'active',
    maxShops: Math.max(preset.maxShops, shopCount || 1),
    maxUsers: preset.maxUsers,
    cycleFeeNaira: preset.quarterlyFeeNaira,
    monthlyFeeNaira: preset.monthlyFeeNaira,
    startDate: (business.createdAt || getTodayYmdUtc()).slice(0, 10),
    renewalDate: '2026-12-31',
    gracePeriodDays: DEFAULT_GRACE_PERIOD_DAYS,
    notes: 'Default commercial license',
  };
}

export interface EvaluatedSubscriptionAccess {
  effectiveStatus:
    | 'active'
    | 'trial'
    | 'expiring_soon'
    | 'grace_period'
    | 'expired'
    | 'suspended';
  daysUntilRenewal: number;
  graceEndDate: string;
  graceDaysRemaining: number;
  isWarningVisible: boolean;
  isBlocked: boolean;
  headline: string;
}

/**
 * Evaluates whether a tenant subscription is active, nearing renewal (within 14 days),
 * inside its grace period (including any post-expiry grace extension), or expired/locked.
 */
export function evaluateSubscriptionAccess(
  sub: BusinessSubscription,
  todayYmd: string = getTodayYmdUtc()
): EvaluatedSubscriptionAccess {
  const standardGraceEnd = addDaysToYmd(
    sub.renewalDate,
    Math.max(0, Number(sub.gracePeriodDays) || 0)
  );
  const effectiveGraceEnd =
    sub.graceExtensionUntil && sub.graceExtensionUntil > standardGraceEnd
      ? sub.graceExtensionUntil
      : standardGraceEnd;

  const daysUntilRenewal = diffDaysBetweenYmd(todayYmd, sub.renewalDate);
  const graceDaysRemaining = diffDaysBetweenYmd(todayYmd, effectiveGraceEnd);

  if (sub.status === 'suspended') {
    return {
      effectiveStatus: 'suspended',
      daysUntilRenewal,
      graceEndDate: effectiveGraceEnd,
      graceDaysRemaining: 0,
      isWarningVisible: true,
      isBlocked: true,
      headline: 'Subscription Suspended',
    };
  }

  // Still before or on renewal date
  if (daysUntilRenewal >= 0) {
    if (daysUntilRenewal <= RENEWAL_WARNING_DAYS) {
      return {
        effectiveStatus: sub.billingCycle === 'trial' ? 'trial' : 'expiring_soon',
        daysUntilRenewal,
        graceEndDate: effectiveGraceEnd,
        graceDaysRemaining,
        isWarningVisible: true,
        isBlocked: false,
        headline:
          sub.billingCycle === 'trial'
            ? daysUntilRenewal === 0
              ? 'Free Trial Ends Today'
              : `Free Trial Ends in ${daysUntilRenewal} Day${daysUntilRenewal === 1 ? '' : 's'}`
            : daysUntilRenewal === 0
            ? 'Subscription Renewal Due Today'
            : `Subscription Renews in ${daysUntilRenewal} Day${daysUntilRenewal === 1 ? '' : 's'}`,
      };
    }
    return {
      effectiveStatus: sub.billingCycle === 'trial' ? 'trial' : 'active',
      daysUntilRenewal,
      graceEndDate: effectiveGraceEnd,
      graceDaysRemaining,
      isWarningVisible: false,
      isBlocked: false,
      headline: sub.billingCycle === 'trial' ? 'Free Trial Active' : 'Subscription Active',
    };
  }

  // Past renewalDate, check if still within grace period or post-expiry grace extension
  if (graceDaysRemaining >= 0) {
    return {
      effectiveStatus: 'grace_period',
      daysUntilRenewal,
      graceEndDate: effectiveGraceEnd,
      graceDaysRemaining,
      isWarningVisible: true,
      isBlocked: false,
      headline:
        graceDaysRemaining === 0
          ? 'Grace Period Ends Today — Renew Now'
          : `Grace Period Active (${graceDaysRemaining} Day${graceDaysRemaining === 1 ? '' : 's'} Left)`,
    };
  }

  // Grace period fully expired
  return {
    effectiveStatus: 'expired',
    daysUntilRenewal,
    graceEndDate: effectiveGraceEnd,
    graceDaysRemaining: 0,
    isWarningVisible: true,
    isBlocked: true,
    headline: 'Subscription Expired',
  };
}

/**
 * Renews a subscription by +1 month (admin-only), +3 months (quarterly), +12 months (annual),
 * or starts a 14-day free trial. Base date is max(today, current renewalDate) for renewals.
 */
export function computeRenewedSubscription(
  sub: BusinessSubscription,
  cycle: SubscriptionBillingCycle,
  todayYmd: string = getTodayYmdUtc(),
  paymentRef?: string
): BusinessSubscription {
  const baseDate =
    cycle === 'trial'
      ? todayYmd
      : sub.renewalDate > todayYmd
      ? sub.renewalDate
      : todayYmd;

  let nextRenewalDate = baseDate;
  if (cycle === 'trial') {
    nextRenewalDate = addDaysToYmd(todayYmd, DEFAULT_TRIAL_DAYS);
  } else if (cycle === 'monthly') {
    nextRenewalDate = addMonthsToYmd(baseDate, 1);
  } else if (cycle === 'quarterly') {
    nextRenewalDate = addMonthsToYmd(baseDate, 3);
  } else {
    nextRenewalDate = addMonthsToYmd(baseDate, 12);
  }

  const fee = getPresetFeeForCycle(sub.tier, cycle);
  return {
    ...sub,
    billingCycle: cycle,
    status: cycle === 'trial' ? 'trial' : 'active',
    cycleFeeNaira: fee,
    renewalDate: nextRenewalDate,
    graceExtensionUntil: undefined,
    ...(paymentRef?.trim() ? { lastPaymentRef: paymentRef.trim() } : {}),
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Extends a business's grace period by `extraDays`, working even after the initial
 * grace period has already expired (extends from max(today, currentGraceEndDate)).
 */
export function computeExtendedGraceSubscription(
  sub: BusinessSubscription,
  extraDays: number,
  todayYmd: string = getTodayYmdUtc()
): BusinessSubscription {
  const safeDays = Math.max(1, Math.min(90, Math.trunc(extraDays)));
  const currentEval = evaluateSubscriptionAccess(sub, todayYmd);
  const anchor =
    currentEval.graceEndDate > todayYmd ? currentEval.graceEndDate : todayYmd;
  const newGraceUntil = addDaysToYmd(anchor, safeDays);

  return {
    ...sub,
    status: 'grace_period',
    graceExtensionUntil: newGraceUntil,
    updatedAt: new Date().toISOString(),
  };
}

export function checkShopQuota(
  sub: BusinessSubscription | null | undefined,
  currentShopCount: number
): { allowed: boolean; message?: string } {
  if (!sub) return { allowed: true };
  if (currentShopCount >= sub.maxShops) {
    return {
      allowed: false,
      message: `Your ${sub.tier.toUpperCase()} plan allows up to ${sub.maxShops} shop${sub.maxShops === 1 ? '' : 's'} (currently ${currentShopCount}). Contact SmartMind POS support to add a branch or upgrade your plan.`,
    };
  }
  return { allowed: true };
}

export function checkStaffQuota(
  sub: BusinessSubscription | null | undefined,
  currentActiveUserCount: number
): { allowed: boolean; message?: string } {
  if (!sub) return { allowed: true };
  if (currentActiveUserCount >= sub.maxUsers) {
    return {
      allowed: false,
      message: `Your ${sub.tier.toUpperCase()} plan allows up to ${sub.maxUsers} staff account${sub.maxUsers === 1 ? '' : 's'} (currently ${currentActiveUserCount}). Contact SmartMind POS support to increase your quota or upgrade.`,
    };
  }
  return { allowed: true };
}
