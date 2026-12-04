import {
  collection,
  doc,
  getDoc,
  getDocs,
  onSnapshot,
  setDoc,
} from 'firebase/firestore';
import { db, isFirebaseConfigured } from '../firebase';
import { BusinessSubscription, PlatformBillingSettings } from '../types/pos';
import {
  DEFAULT_GRACE_PERIOD_DAYS,
  DEFAULT_PLATFORM_BILLING_SETTINGS,
  getPresetFeeForCycle,
  getTodayYmdUtc,
} from '../utils/subscriptionHelpers';

const TENANT_SUBSCRIPTIONS_COLLECTION = 'tenant_subscriptions';
const PLATFORM_SETTINGS_COLLECTION = 'platform_settings';
const BILLING_SETTINGS_DOC_ID = 'billing';

function normalizeSubscriptionDoc(
  businessId: string,
  data: Record<string, any>
): BusinessSubscription {
  const tier = (data.tier || 'starter') as BusinessSubscription['tier'];
  const billingCycle = (data.billingCycle ||
    'quarterly') as BusinessSubscription['billingCycle'];
  const cycleFeeNaira =
    typeof data.cycleFeeNaira === 'number'
      ? data.cycleFeeNaira
      : typeof data.monthlyFeeNaira === 'number'
      ? data.monthlyFeeNaira
      : getPresetFeeForCycle(tier, billingCycle);
  const monthlyFeeNaira =
    typeof data.monthlyFeeNaira === 'number'
      ? data.monthlyFeeNaira
      : getPresetFeeForCycle(tier, 'monthly');

  return {
    businessId: String(data.businessId || businessId),
    businessName: String(data.businessName || ''),
    tier,
    billingCycle,
    status: (data.status || 'active') as BusinessSubscription['status'],
    maxShops: Math.max(1, Number(data.maxShops || 1)),
    maxUsers: Math.max(1, Number(data.maxUsers || 5)),
    cycleFeeNaira,
    monthlyFeeNaira,
    startDate: String(data.startDate || getTodayYmdUtc()),
    renewalDate: String(data.renewalDate || '2026-12-31'),
    gracePeriodDays: Math.max(
      0,
      Number(
        data.gracePeriodDays !== undefined
          ? data.gracePeriodDays
          : DEFAULT_GRACE_PERIOD_DAYS
      )
    ),
    ...(typeof data.graceExtensionUntil === 'string' &&
    data.graceExtensionUntil.trim()
      ? { graceExtensionUntil: data.graceExtensionUntil.trim() }
      : {}),
    ...(typeof data.lastPaymentRef === 'string' && data.lastPaymentRef.trim()
      ? { lastPaymentRef: data.lastPaymentRef.trim() }
      : {}),
    ...(typeof data.notes === 'string' ? { notes: data.notes } : {}),
    ...(typeof data.updatedAt === 'string' ? { updatedAt: data.updatedAt } : {}),
  };
}

export async function listAllTenantSubscriptions(): Promise<
  BusinessSubscription[]
> {
  if (!isFirebaseConfigured || !db) return [];
  try {
    const snap = await getDocs(collection(db, TENANT_SUBSCRIPTIONS_COLLECTION));
    return snap.docs.map((d) => normalizeSubscriptionDoc(d.id, d.data()));
  } catch (err) {
    console.warn('[SubscriptionCloud] Failed to list tenant subscriptions:', err);
    return [];
  }
}

export async function getBusinessSubscription(
  businessId: string
): Promise<BusinessSubscription | null> {
  if (!isFirebaseConfigured || !db || !businessId) return null;
  try {
    const snap = await getDoc(
      doc(db, TENANT_SUBSCRIPTIONS_COLLECTION, businessId)
    );
    if (!snap.exists()) return null;
    return normalizeSubscriptionDoc(snap.id, snap.data());
  } catch (err) {
    console.warn(
      `[SubscriptionCloud] Failed to load subscription for ${businessId}:`,
      err
    );
    return null;
  }
}

export async function saveBusinessSubscription(
  sub: BusinessSubscription
): Promise<void> {
  if (!isFirebaseConfigured || !db || !sub.businessId) return;
  const payload: Record<string, any> = {
    businessId: sub.businessId,
    businessName: sub.businessName,
    tier: sub.tier,
    billingCycle: sub.billingCycle,
    status: sub.status,
    maxShops: Math.max(1, Number(sub.maxShops) || 1),
    maxUsers: Math.max(1, Number(sub.maxUsers) || 5),
    cycleFeeNaira: Math.max(0, Number(sub.cycleFeeNaira) || 0),
    monthlyFeeNaira: Math.max(0, Number(sub.monthlyFeeNaira) || 0),
    startDate: sub.startDate,
    renewalDate: sub.renewalDate,
    gracePeriodDays: Math.max(0, Number(sub.gracePeriodDays) || 0),
    graceExtensionUntil: sub.graceExtensionUntil || '',
    lastPaymentRef: sub.lastPaymentRef || '',
    notes: sub.notes || '',
    updatedAt: new Date().toISOString(),
  };
  await setDoc(doc(db, TENANT_SUBSCRIPTIONS_COLLECTION, sub.businessId), payload, {
    merge: true,
  });
}

export function subscribeToBusinessSubscription(
  businessId: string,
  onChange: (sub: BusinessSubscription | null) => void
): () => void {
  if (!isFirebaseConfigured || !db || !businessId) {
    return () => {};
  }
  const ref = doc(db, TENANT_SUBSCRIPTIONS_COLLECTION, businessId);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onChange(null);
        return;
      }
      onChange(normalizeSubscriptionDoc(snap.id, snap.data()));
    },
    (err) => {
      console.warn('[SubscriptionCloud] Live subscription listener error:', err);
    }
  );
}

export async function getPlatformBillingSettings(): Promise<PlatformBillingSettings> {
  if (!isFirebaseConfigured || !db) {
    return { ...DEFAULT_PLATFORM_BILLING_SETTINGS };
  }
  try {
    const snap = await getDoc(
      doc(db, PLATFORM_SETTINGS_COLLECTION, BILLING_SETTINGS_DOC_ID)
    );
    if (!snap.exists()) {
      return { ...DEFAULT_PLATFORM_BILLING_SETTINGS };
    }
    const d = snap.data();
    return {
      bankName: String(d.bankName || DEFAULT_PLATFORM_BILLING_SETTINGS.bankName),
      accountNumber: String(
        d.accountNumber || DEFAULT_PLATFORM_BILLING_SETTINGS.accountNumber
      ),
      accountName: String(
        d.accountName || DEFAULT_PLATFORM_BILLING_SETTINGS.accountName
      ),
      whatsappPhone: String(
        d.whatsappPhone || DEFAULT_PLATFORM_BILLING_SETTINGS.whatsappPhone
      ),
      renewalInstructions: String(
        d.renewalInstructions ||
          DEFAULT_PLATFORM_BILLING_SETTINGS.renewalInstructions ||
          ''
      ),
      updatedAt: typeof d.updatedAt === 'string' ? d.updatedAt : undefined,
    };
  } catch (err) {
    console.warn('[SubscriptionCloud] Failed to load billing settings:', err);
    return { ...DEFAULT_PLATFORM_BILLING_SETTINGS };
  }
}

export async function savePlatformBillingSettings(
  settings: PlatformBillingSettings
): Promise<void> {
  if (!isFirebaseConfigured || !db) return;
  await setDoc(
    doc(db, PLATFORM_SETTINGS_COLLECTION, BILLING_SETTINGS_DOC_ID),
    {
      bankName: settings.bankName.trim(),
      accountNumber: settings.accountNumber.trim(),
      accountName: settings.accountName.trim(),
      whatsappPhone: settings.whatsappPhone.trim(),
      renewalInstructions: (settings.renewalInstructions || '').trim(),
      updatedAt: new Date().toISOString(),
    },
    { merge: true }
  );
}

export function subscribeToPlatformBillingSettings(
  onChange: (settings: PlatformBillingSettings) => void
): () => void {
  if (!isFirebaseConfigured || !db) {
    return () => {};
  }
  const ref = doc(db, PLATFORM_SETTINGS_COLLECTION, BILLING_SETTINGS_DOC_ID);
  return onSnapshot(
    ref,
    (snap) => {
      if (!snap.exists()) {
        onChange({ ...DEFAULT_PLATFORM_BILLING_SETTINGS });
        return;
      }
      const d = snap.data();
      onChange({
        bankName: String(
          d.bankName || DEFAULT_PLATFORM_BILLING_SETTINGS.bankName
        ),
        accountNumber: String(
          d.accountNumber || DEFAULT_PLATFORM_BILLING_SETTINGS.accountNumber
        ),
        accountName: String(
          d.accountName || DEFAULT_PLATFORM_BILLING_SETTINGS.accountName
        ),
        whatsappPhone: String(
          d.whatsappPhone || DEFAULT_PLATFORM_BILLING_SETTINGS.whatsappPhone
        ),
        renewalInstructions: String(
          d.renewalInstructions ||
            DEFAULT_PLATFORM_BILLING_SETTINGS.renewalInstructions ||
            ''
        ),
        updatedAt: typeof d.updatedAt === 'string' ? d.updatedAt : undefined,
      });
    },
    (err) => {
      console.warn('[SubscriptionCloud] Billing settings listener error:', err);
    }
  );
}
