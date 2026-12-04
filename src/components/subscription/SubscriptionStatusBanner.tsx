import React from 'react';
import { AlertTriangle, Clock, CreditCard, Phone } from 'lucide-react';
import {
  BusinessSubscription,
  PlatformBillingSettings,
} from '../../types/pos';
import {
  EvaluatedSubscriptionAccess,
  formatBillingCycleShort,
} from '../../utils/subscriptionHelpers';

interface SubscriptionStatusBannerProps {
  subscription: BusinessSubscription;
  access: EvaluatedSubscriptionAccess;
  billingSettings: PlatformBillingSettings;
}

export const SubscriptionStatusBanner: React.FC<
  SubscriptionStatusBannerProps
> = ({ subscription, access, billingSettings }) => {
  if (!access.isWarningVisible || access.isBlocked) return null;

  const isGrace = access.effectiveStatus === 'grace_period';

  return (
    <div
      role="status"
      className={`px-4 py-2.5 border-b text-xs flex flex-col lg:flex-row lg:items-center justify-between gap-2 ${
        isGrace
          ? 'bg-rose-50 border-rose-200 text-rose-950'
          : 'bg-amber-50 border-amber-200 text-amber-950'
      }`}
    >
      <div className="flex items-start sm:items-center gap-2">
        {isGrace ? (
          <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5 sm:mt-0" />
        ) : (
          <Clock className="w-4 h-4 text-amber-600 shrink-0 mt-0.5 sm:mt-0" />
        )}
        <div>
          <span className="font-bold">{access.headline}.</span>{' '}
          <span>
            Plan: <strong className="uppercase">{subscription.tier}</strong>
            {subscription.billingCycle !== 'trial' &&
            subscription.cycleFeeNaira > 0
              ? ` (₦${subscription.cycleFeeNaira.toLocaleString()}${formatBillingCycleShort(subscription.billingCycle)})`
              : ''}
            {' · '}
            {isGrace
              ? `Grace ends on ${access.graceEndDate}`
              : `Due ${subscription.renewalDate}`}
            .
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-medium">
        <span className="inline-flex items-center gap-1">
          <CreditCard className="w-3.5 h-3.5 opacity-75" />
          <span>
            {billingSettings.bankName}:{' '}
            <strong className="font-mono">{billingSettings.accountNumber}</strong>{' '}
            ({billingSettings.accountName})
          </span>
        </span>
        <span className="inline-flex items-center gap-1">
          <Phone className="w-3.5 h-3.5 opacity-75" />
          <span>
            WhatsApp:{' '}
            <strong className="font-mono">{billingSettings.whatsappPhone}</strong>
          </span>
        </span>
      </div>
    </div>
  );
};
