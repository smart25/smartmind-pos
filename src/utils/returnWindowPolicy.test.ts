import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  canOverrideExpiredReturnWindow,
  evaluateReceiptReturnWindow,
  formatReturnPolicyReceiptNote,
} from './returnWindowPolicy';

describe('Return Window Policy', () => {
  it('allows returns anytime when returnWindowDays is null or undefined (No Limit)', () => {
    const nullRes = evaluateReceiptReturnWindow('2026-01-01 10:00:00', null, '2026-12-29');
    assert.equal(nullRes.hasLimit, false);
    assert.equal(nullRes.isExpired, false);
    assert.equal(nullRes.returnWindowDays, null);

    const undefRes = evaluateReceiptReturnWindow('2026-01-01 10:00:00', undefined, '2026-12-29');
    assert.equal(undefRes.hasLimit, false);
    assert.equal(undefRes.isExpired, false);
  });

  it('enforces same-day (0), 7-day, 14-day, and custom day windows accurately', () => {
    // Same Day (0)
    assert.equal(
      evaluateReceiptReturnWindow('2026-12-29 08:00:00', 0, '2026-12-29').isExpired,
      false
    );
    const sameDayExpired = evaluateReceiptReturnWindow('2026-12-28 23:55:00', 0, '2026-12-29');
    assert.equal(sameDayExpired.isExpired, true);
    assert.equal(sameDayExpired.daysElapsed, 1);

    // 7 Days
    assert.equal(
      evaluateReceiptReturnWindow('2026-12-22 10:00:00', 7, '2026-12-29').isExpired,
      false
    );
    const sevenExpired = evaluateReceiptReturnWindow('2026-12-21 10:00:00', 7, '2026-12-29');
    assert.equal(sevenExpired.isExpired, true);
    assert.equal(sevenExpired.daysElapsed, 8);

    // 14 Days
    assert.equal(
      evaluateReceiptReturnWindow('2026-12-15 10:00:00', 14, '2026-12-29').isExpired,
      false
    );
    assert.equal(
      evaluateReceiptReturnWindow('2026-12-14 10:00:00', 14, '2026-12-29').isExpired,
      true
    );

    // Custom 45 Days
    assert.equal(
      evaluateReceiptReturnWindow('2026-11-15 10:00:00', 45, '2026-12-29').isExpired,
      false
    );
    assert.equal(
      evaluateReceiptReturnWindow('2026-11-10 10:00:00', 45, '2026-12-29').isExpired,
      true
    );
  });

  it('permits expired return overrides only for business_owner and platform_admin', () => {
    assert.equal(canOverrideExpiredReturnWindow({ role: 'business_owner' }), true);
    assert.equal(canOverrideExpiredReturnWindow({ role: 'platform_admin' }), true);
    assert.equal(canOverrideExpiredReturnWindow({ role: 'shop_manager' }), false);
    assert.equal(canOverrideExpiredReturnWindow({ role: 'cashier' }), false);
    assert.equal(canOverrideExpiredReturnWindow(null), false);
  });

  it('formats optional receipt footer note accurately', () => {
    assert.equal(
      formatReturnPolicyReceiptNote(0, true),
      'Returns accepted same day only with original receipt.'
    );
    assert.equal(
      formatReturnPolicyReceiptNote(1, true),
      'Returns accepted within 1 day with original receipt.'
    );
    assert.equal(
      formatReturnPolicyReceiptNote(7, true),
      'Returns accepted within 7 days with original receipt.'
    );
    assert.equal(formatReturnPolicyReceiptNote(null, true), null);
    assert.equal(formatReturnPolicyReceiptNote(7, false), null);
  });
});
