import React from 'react';
import {
  CreditCard,
  LogOut,
  Phone,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import {
  Business,
  BusinessSubscription,
  PlatformBillingSettings,
  User,
} from '../../types/pos';
import {
  EvaluatedSubscriptionAccess,
  formatBillingCycleShort,
} from '../../utils/subscriptionHelpers';

interface SubscriptionExpiredScreenProps {
  business: Business;
  currentUser: User;
  subscription: BusinessSubscription;
  access: EvaluatedSubscriptionAccess;
  billingSettings: PlatformBillingSettings;
  onRefresh: () => void;
  onSignOut: () => void;
}

export const SubscriptionExpiredScreen: React.FC<
  SubscriptionExpiredScreenProps
> = ({
  business,
  currentUser,
  subscription,
  access,
  billingSettings,
  onRefresh,
  onSignOut,
}) => {
  const isOwner = currentUser.role === 'business_owner';

  return (
    <div className="min-h-screen bg-slate-100 flex items-center justify-center p-4">
      <div className="max-w-lg w-full bg-white rounded-2xl border border-slate-200 shadow-lg p-6 sm:p-8 space-y-5">
        <div className="flex items-start gap-3">
          <div className="p-3 rounded-xl bg-rose-100 text-rose-700 shrink-0">
            <ShieldAlert className="w-6 h-6" />
          </div>
          <div>
            <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase bg-rose-100 text-rose-800 mb-1">
              {access.effectiveStatus === 'suspended'
                ? 'License Suspended'
                : 'Subscription Expired'}
            </span>
            <h1 className="text-xl font-display font-bold text-slate-900">
              {business.name} — Renewal Required
            </h1>
            <p className="text-xs text-slate-600 mt-1">
              Your SmartMind POS subscription and grace period ended on{' '}
              <strong className="font-mono text-slate-900">
                {access.graceEndDate}
              </strong>
              . All your products, sales history, and staff records remain safely
              stored in Cloud Firestore and will unlock immediately upon renewal.
            </p>
          </div>
        </div>

        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-2 text-xs">
          <div className="flex justify-between">
            <span className="text-slate-500">Current Plan</span>
            <span className="font-bold text-slate-900 uppercase">
              {subscription.tier} ({subscription.maxShops} shop
              {subscription.maxShops === 1 ? '' : 's'} · {subscription.maxUsers}{' '}
              staff)
            </span>
          </div>
          {subscription.billingCycle !== 'trial' &&
            subscription.cycleFeeNaira > 0 && (
              <div className="flex justify-between">
                <span className="text-slate-500">Renewal Fee</span>
                <span className="font-mono font-bold text-emerald-700">
                  ₦{subscription.cycleFeeNaira.toLocaleString()}
                  {formatBillingCycleShort(subscription.billingCycle)}
                </span>
              </div>
            )}
          <div className="flex justify-between">
            <span className="text-slate-500">Original Renewal Date</span>
            <span className="font-mono text-slate-800">
              {subscription.renewalDate}
            </span>
          </div>
        </div>

        {isOwner ? (
          <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 space-y-2.5 text-xs text-emerald-950">
            <div className="font-bold text-sm flex items-center gap-1.5 text-emerald-900">
              <CreditCard className="w-4 h-4" />
              <span>Bank Transfer Renewal Details</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
              <div>
                <span className="text-[11px] text-emerald-700 block">
                  Bank Name
                </span>
                <strong className="text-sm">{billingSettings.bankName}</strong>
              </div>
              <div>
                <span className="text-[11px] text-emerald-700 block">
                  Account Number
                </span>
                <strong className="text-sm font-mono">
                  {billingSettings.accountNumber}
                </strong>
              </div>
              <div>
                <span className="text-[11px] text-emerald-700 block">
                  Account Name
                </span>
                <strong className="text-sm">
                  {billingSettings.accountName}
                </strong>
              </div>
              <div>
                <span className="text-[11px] text-emerald-700 block">
                  WhatsApp / Support Phone
                </span>
                <strong className="text-sm font-mono inline-flex items-center gap-1">
                  <Phone className="w-3.5 h-3.5" />
                  {billingSettings.whatsappPhone}
                </strong>
              </div>
            </div>
            {billingSettings.renewalInstructions && (
              <p className="text-[11px] text-emerald-800 pt-1 border-t border-emerald-200">
                {billingSettings.renewalInstructions}
              </p>
            )}
          </div>
        ) : (
          <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900">
            Please notify your Business Owner (
            <strong>{business.ownerName}</strong>) to renew the SmartMind POS
            subscription. Once renewed, click <strong>Check Status</strong>{' '}
            below to resume work immediately.
          </div>
        )}

        <div className="flex items-center justify-between gap-3 pt-2">
          <button
            type="button"
            onClick={onRefresh}
            className="flex-1 py-2.5 px-4 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition"
          >
            <RefreshCw className="w-4 h-4" />
            <span>Check Renewal Status</span>
          </button>
          <button
            type="button"
            onClick={onSignOut}
            className="py-2.5 px-4 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 font-semibold text-xs flex items-center justify-center gap-1.5 cursor-pointer transition"
          >
            <LogOut className="w-4 h-4" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </div>
  );
};
