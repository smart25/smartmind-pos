import test from 'node:test';
import assert from 'node:assert/strict';
import {
  checkShopQuota,
  checkStaffQuota,
  computeExtendedGraceSubscription,
  computeRenewedSubscription,
  DEFAULT_PLATFORM_BILLING_SETTINGS,
  evaluateSubscriptionAccess,
} from './subscriptionHelpers';
import { BusinessSubscription } from '../types/pos';
import { evaluateServerSubscriptionLock } from '../../functions/src/core';

const baseSub: BusinessSubscription = {
  businessId: 'biz-live-0001',
  businessName: 'Demo Mart',
  tier: 'starter',
  billingCycle: 'quarterly',
  status: 'active',
  maxShops: 1,
  maxUsers: 5,
  cycleFeeNaira: 45000,
  monthlyFeeNaira: 15000,
  startDate: '2026-09-01',
  renewalDate: '2026-12-01',
  gracePeriodDays: 7,
};

test('Default platform billing settings contain configured UBA & WhatsApp details', () => {
  assert.equal(DEFAULT_PLATFORM_BILLING_SETTINGS.bankName, 'UBA');
  assert.equal(DEFAULT_PLATFORM_BILLING_SETTINGS.accountNumber, '2056318357');
  assert.equal(DEFAULT_PLATFORM_BILLING_SETTINGS.accountName, 'Nwokolo Smart');
  assert.equal(DEFAULT_PLATFORM_BILLING_SETTINGS.whatsappPhone, '08060623279');
});

test('evaluateSubscriptionAccess handles active, 14-day warning, grace period, expiry, and post-expiry grace extension', () => {
  // 20 days before renewal -> active, no warning, not blocked
  const active = evaluateSubscriptionAccess(baseSub, '2026-11-11');
  assert.equal(active.effectiveStatus, 'active');
  assert.equal(active.isWarningVisible, false);
  assert.equal(active.isBlocked, false);

  // 10 days before renewal -> expiring_soon warning, not blocked
  const warning = evaluateSubscriptionAccess(baseSub, '2026-11-21');
  assert.equal(warning.effectiveStatus, 'expiring_soon');
  assert.equal(warning.isWarningVisible, true);
  assert.equal(warning.isBlocked, false);
  assert.equal(warning.daysUntilRenewal, 10);

  // 3 days past renewal (within 7-day grace) -> grace_period, not blocked
  const grace = evaluateSubscriptionAccess(baseSub, '2026-12-04');
  assert.equal(grace.effectiveStatus, 'grace_period');
  assert.equal(grace.isBlocked, false);
  assert.equal(grace.graceDaysRemaining, 4);

  // 10 days past renewal (past 7-day grace) -> expired & blocked
  const expired = evaluateSubscriptionAccess(baseSub, '2026-12-11');
  assert.equal(expired.effectiveStatus, 'expired');
  assert.equal(expired.isBlocked, true);

  // Post-expiry grace extension (+5 days on 2026-12-11 -> unlocks until 2026-12-16)
  const extended = computeExtendedGraceSubscription(baseSub, 5, '2026-12-11');
  assert.equal(extended.graceExtensionUntil, '2026-12-16');
  const afterExtend = evaluateSubscriptionAccess(extended, '2026-12-11');
  assert.equal(afterExtend.effectiveStatus, 'grace_period');
  assert.equal(afterExtend.isBlocked, false);
  assert.equal(afterExtend.graceDaysRemaining, 5);
});

test('computeRenewedSubscription supports Quarterly, Annual, admin-only Monthly, and 14-day Trial', () => {
  const qtr = computeRenewedSubscription(baseSub, 'quarterly', '2026-12-10', 'UBA-REF-01');
  assert.equal(qtr.billingCycle, 'quarterly');
  assert.equal(qtr.renewalDate, '2027-03-10');
  assert.equal(qtr.cycleFeeNaira, 45000);
  assert.equal(qtr.lastPaymentRef, 'UBA-REF-01');

  const ann = computeRenewedSubscription(baseSub, 'annual', '2026-12-10');
  assert.equal(ann.billingCycle, 'annual');
  assert.equal(ann.renewalDate, '2027-12-10');
  assert.equal(ann.cycleFeeNaira, 150000);

  const mo = computeRenewedSubscription(baseSub, 'monthly', '2026-12-10');
  assert.equal(mo.billingCycle, 'monthly');
  assert.equal(mo.renewalDate, '2027-01-10');
  assert.equal(mo.cycleFeeNaira, 15000);

  const trial = computeRenewedSubscription(baseSub, 'trial', '2026-12-10');
  assert.equal(trial.billingCycle, 'trial');
  assert.equal(trial.status, 'trial');
  assert.equal(trial.renewalDate, '2026-12-24');
  assert.equal(trial.cycleFeeNaira, 0);
});

test('Shop and Staff quota checks block exceeding tier limits', () => {
  assert.equal(checkShopQuota(baseSub, 0).allowed, true);
  assert.equal(checkShopQuota(baseSub, 1).allowed, false);
  assert.equal(checkStaffQuota(baseSub, 4).allowed, true);
  assert.equal(checkStaffQuota(baseSub, 5).allowed, false);
});

test('Server-side evaluateServerSubscriptionLock blocks expired/suspended licenses and honors grace extensions', () => {
  // Missing subscription doc (legacy tenant) -> allowed
  assert.equal(evaluateServerSubscriptionLock(null, '2026-12-15').blocked, false);

  // Within initial 7-day grace period -> allowed
  assert.equal(evaluateServerSubscriptionLock(baseSub, '2026-12-08').blocked, false);

  // Past initial 7-day grace period -> blocked
  const expiredRes = evaluateServerSubscriptionLock(baseSub, '2026-12-09');
  assert.equal(expiredRes.blocked, true);
  assert.match(expiredRes.reason || '', /SUBSCRIPTION_EXPIRED/);

  // Post-expiry grace extension unlocks until graceExtensionUntil
  const extended = { ...baseSub, status: 'grace_period', graceExtensionUntil: '2026-12-16' };
  assert.equal(evaluateServerSubscriptionLock(extended, '2026-12-12').blocked, false);
  assert.equal(evaluateServerSubscriptionLock(extended, '2026-12-17').blocked, true);

  // Suspended -> always blocked even if renewalDate is in the future
  const suspended = { ...baseSub, status: 'suspended', renewalDate: '2027-12-31' };
  const suspRes = evaluateServerSubscriptionLock(suspended, '2026-12-01');
  assert.equal(suspRes.blocked, true);
  assert.match(suspRes.reason || '', /SUBSCRIPTION_SUSPENDED/);
});
