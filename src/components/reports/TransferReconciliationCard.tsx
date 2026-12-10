import React from 'react';
import { ArrowLeftRight, ArrowUpRight, ArrowDownLeft } from 'lucide-react';
import type { ShopTransferReconciliationSummary } from '../../utils/transferReconciliation';
import { formatCurrency } from '../../utils/posCalculations';

interface TransferReconciliationCardProps {
  summary: ShopTransferReconciliationSummary;
  currencySymbol: string;
  shopName: string;
  filterContextLabel?: string;
}

export const TransferReconciliationCard: React.FC<TransferReconciliationCardProps> = ({
  summary,
  currencySymbol,
  shopName,
  filterContextLabel,
}) => {
  return (
    <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
      <div className="px-5 py-3.5 bg-slate-50 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-display font-bold text-slate-900 flex items-center gap-2">
            <ArrowLeftRight className="w-4 h-4 text-emerald-700" />
            <span>Product Transfers Reconciliation — {shopName}</span>
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Stock moved between shops{filterContextLabel ? ` · ${filterContextLabel}` : ''} ·{' '}
            <span className="font-medium text-slate-700">
              Excluded from cash/sales revenue (reconciles stock deducted/added at closing)
            </span>
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs font-mono">
          <span className="px-2.5 py-1 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 font-semibold">
            Out: −{summary.outgoingUnits} units
          </span>
          <span className="px-2.5 py-1 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 font-semibold">
            In: +{summary.incomingUnits} units
          </span>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 divide-y sm:divide-y-0 sm:divide-x divide-slate-200 border-b border-slate-200">
        <div className="p-4">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-rose-700">
            <ArrowUpRight className="w-3.5 h-3.5" />
            <span>Transferred Out (Deducted)</span>
          </div>
          <p className="text-lg font-display font-bold text-slate-900 mt-1 font-mono tabular-nums">
            {summary.outgoingUnits} units
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {summary.outgoingCount} transfer{summary.outgoingCount === 1 ? '' : 's'} · Retail value:{' '}
            <strong className="text-slate-700">
              {formatCurrency(summary.outgoingRetailValue, currencySymbol)}
            </strong>
          </p>
        </div>

        <div className="p-4">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700">
            <ArrowDownLeft className="w-3.5 h-3.5" />
            <span>Transferred In (Received)</span>
          </div>
          <p className="text-lg font-display font-bold text-slate-900 mt-1 font-mono tabular-nums">
            {summary.incomingUnits} units
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {summary.incomingCount} transfer{summary.incomingCount === 1 ? '' : 's'} · Retail value:{' '}
            <strong className="text-slate-700">
              {formatCurrency(summary.incomingRetailValue, currencySymbol)}
            </strong>
          </p>
        </div>

        <div className="p-4">
          <p className="text-xs font-semibold text-slate-600">Net Transfer Stock Impact</p>
          <p
            className={`text-lg font-display font-bold mt-1 font-mono tabular-nums ${
              summary.netUnitsDelta < 0
                ? 'text-rose-700'
                : summary.netUnitsDelta > 0
                ? 'text-emerald-700'
                : 'text-slate-900'
            }`}
          >
            {summary.netUnitsDelta > 0 ? `+${summary.netUnitsDelta}` : summary.netUnitsDelta} units
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">
            Accounts for physical stock difference vs. sales receipts
          </p>
        </div>
      </div>

      {/* Detailed Transfer Rows */}
      {summary.entries.length === 0 ? (
        <div className="px-5 py-6 text-center text-xs text-slate-500">
          No product transfers recorded for this shop in the selected period and user filter.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="py-2.5 px-4 font-semibold">Transfer #</th>
                <th className="py-2.5 px-4 font-semibold">Direction &amp; Branch</th>
                <th className="py-2.5 px-4 font-semibold">Items</th>
                <th className="py-2.5 px-4 font-semibold">Operator</th>
                <th className="py-2.5 px-4 font-semibold text-right">Units</th>
                <th className="py-2.5 px-4 font-semibold text-right">Retail Value</th>
                <th className="py-2.5 px-4 font-semibold text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {summary.entries.map((entry) => (
                <tr key={entry.id} className="hover:bg-slate-50/80">
                  <td className="py-2.5 px-4 font-mono font-semibold text-slate-900 whitespace-nowrap">
                    {entry.transferNumber}
                    <div className="text-[10px] font-normal text-slate-400">
                      {entry.dateYmd}
                    </div>
                  </td>
                  <td className="py-2.5 px-4 whitespace-nowrap">
                    {entry.direction === 'outgoing' ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-rose-50 text-rose-700 border border-rose-200">
                        <ArrowUpRight className="w-3 h-3" />
                        Out → {entry.counterpartyShopName}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        <ArrowDownLeft className="w-3 h-3" />
                        In ← {entry.counterpartyShopName}
                      </span>
                    )}
                  </td>
                  <td className="py-2.5 px-4 text-slate-700 max-w-xs truncate" title={entry.itemsSummary}>
                    {entry.itemsSummary}
                  </td>
                  <td className="py-2.5 px-4 text-slate-700 whitespace-nowrap">
                    {entry.operatorUserName}
                  </td>
                  <td
                    className={`py-2.5 px-4 text-right font-mono font-bold whitespace-nowrap ${
                      entry.direction === 'outgoing' ? 'text-rose-700' : 'text-emerald-700'
                    }`}
                  >
                    {entry.direction === 'outgoing'
                      ? `−${entry.totalUnits}`
                      : `+${entry.totalUnits}`}
                  </td>
                  <td className="py-2.5 px-4 text-right font-mono text-slate-800 whitespace-nowrap">
                    {formatCurrency(entry.retailValue, currencySymbol)}
                  </td>
                  <td className="py-2.5 px-4 text-right whitespace-nowrap">
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
                        entry.status === 'completed'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {entry.status === 'completed' ? 'Completed' : 'In Transit'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
