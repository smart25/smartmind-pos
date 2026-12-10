import type { ProductTransfer } from '../types/pos';

export interface ReconciledTransferEntry {
  id: string;
  transferNumber: string;
  direction: 'outgoing' | 'incoming';
  counterpartyShopName: string;
  status: 'pending' | 'completed';
  dateYmd: string;
  timestampIso: string;
  operatorUserId: string;
  operatorUserName: string;
  totalItems: number;
  totalUnits: number;
  costValue: number;
  retailValue: number;
  itemsSummary: string;
}

export interface ShopTransferReconciliationSummary {
  entries: ReconciledTransferEntry[];
  outgoingCount: number;
  outgoingUnits: number;
  outgoingCostValue: number;
  outgoingRetailValue: number;
  incomingCount: number;
  incomingUnits: number;
  incomingCostValue: number;
  incomingRetailValue: number;
  netUnitsDelta: number;
}

/**
 * Extracts YYYY-MM-DD in local calendar format from an ISO timestamp or YYYY-MM-DD string.
 */
export function extractTransferDateYmd(isoOrDate?: string): string {
  if (!isoOrDate) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(isoOrDate)) return isoOrDate;
  const parsed = new Date(isoOrDate);
  if (Number.isNaN(parsed.getTime())) {
    const match = isoOrDate.match(/(\d{4}-\d{2}-\d{2})/);
    return match ? match[1] : '';
  }
  const y = parsed.getFullYear();
  const m = String(parsed.getMonth() + 1).padStart(2, '0');
  const d = String(parsed.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Reconciles product transfers for a shop over an optional date range & user filter.
 * - Outgoing (`sourceShopId === shopId`): includes both `pending` (stock already deducted at dispatch)
 *   and `completed` transfers; excludes `cancelled` and `rejected` (stock restored).
 * - Incoming (`destinationShopId === shopId`): includes `completed` transfers (stock added on receipt).
 * - Does NOT mix into cash/sales revenue — strictly tracks stock movement for closing reconciliation.
 */
export function reconcileShopTransfersForPeriod(params: {
  transfers: ProductTransfer[];
  shopId: string;
  businessId: string;
  startDate?: string;
  endDate?: string;
  userId?: string;
}): ShopTransferReconciliationSummary {
  const {
    transfers,
    shopId,
    businessId,
    startDate = '',
    endDate = '',
    userId = 'all',
  } = params;

  const entries: ReconciledTransferEntry[] = [];
  let outgoingCount = 0;
  let outgoingUnits = 0;
  let outgoingCostValue = 0;
  let outgoingRetailValue = 0;
  let incomingCount = 0;
  let incomingUnits = 0;
  let incomingCostValue = 0;
  let incomingRetailValue = 0;

  for (const t of transfers) {
    if (t.businessId !== businessId) continue;
    if (t.status === 'cancelled' || t.status === 'rejected') continue;

    const isOutgoing = t.sourceShopId === shopId;
    const isIncoming = t.destinationShopId === shopId;
    if (!isOutgoing && !isIncoming) continue;

    // Outgoing deducts stock immediately at dispatch (pending OR completed).
    // Incoming adds stock only when confirmed/completed.
    if (isOutgoing) {
      const timestampIso = t.initiatedAt || t.createdAt;
      const dateYmd = extractTransferDateYmd(timestampIso);
      if (startDate && dateYmd && dateYmd < startDate) continue;
      if (endDate && dateYmd && dateYmd > endDate) continue;

      if (userId && userId !== 'all' && t.initiatedByUserId !== userId) {
        continue;
      }

      const units = t.items.reduce((sum, item) => sum + (item.quantity || 0), 0);
      const costVal = Math.round(
        t.items.reduce(
          (sum, item) => sum + (item.quantity || 0) * (item.costPrice || 0),
          0
        ) * 100
      ) / 100;
      const retailVal = Math.round(
        t.items.reduce(
          (sum, item) => sum + (item.quantity || 0) * (item.sellingPrice || 0),
          0
        ) * 100
      ) / 100;

      outgoingCount += 1;
      outgoingUnits += units;
      outgoingCostValue = Math.round((outgoingCostValue + costVal) * 100) / 100;
      outgoingRetailValue = Math.round((outgoingRetailValue + retailVal) * 100) / 100;

      entries.push({
        id: `${t.id}-out`,
        transferNumber: t.transferNumber,
        direction: 'outgoing',
        counterpartyShopName: t.destinationShopName,
        status: t.status === 'completed' ? 'completed' : 'pending',
        dateYmd,
        timestampIso,
        operatorUserId: t.initiatedByUserId,
        operatorUserName: t.initiatedByUserName,
        totalItems: t.items.length,
        totalUnits: units,
        costValue: costVal,
        retailValue: retailVal,
        itemsSummary: t.items
          .slice(0, 2)
          .map((i) => `${i.productName} (${i.quantity})`)
          .join(', ') + (t.items.length > 2 ? ` +${t.items.length - 2} more` : ''),
      });
    } else if (isIncoming && t.status === 'completed') {
      const timestampIso = t.confirmedAt || t.updatedAt || t.initiatedAt || t.createdAt;
      const dateYmd = extractTransferDateYmd(timestampIso);
      if (startDate && dateYmd && dateYmd < startDate) continue;
      if (endDate && dateYmd && dateYmd > endDate) continue;

      const operatorId = t.confirmedByUserId || t.initiatedByUserId;
      const operatorName = t.confirmedByUserName || t.initiatedByUserName;
      if (
        userId &&
        userId !== 'all' &&
        t.confirmedByUserId !== userId &&
        t.initiatedByUserId !== userId
      ) {
        continue;
      }

      const units = t.items.reduce(
        (sum, item) => sum + (item.quantity || 0),
        0
      );
      const costVal = Math.round(
        t.items.reduce(
          (sum, item) =>
            sum + (item.quantity || 0) * (item.costPrice || 0),
          0
        ) * 100
      ) / 100;
      const retailVal = Math.round(
        t.items.reduce(
          (sum, item) =>
            sum + (item.quantity || 0) * (item.sellingPrice || 0),
          0
        ) * 100
      ) / 100;

      incomingCount += 1;
      incomingUnits += units;
      incomingCostValue = Math.round((incomingCostValue + costVal) * 100) / 100;
      incomingRetailValue = Math.round((incomingRetailValue + retailVal) * 100) / 100;

      entries.push({
        id: `${t.id}-in`,
        transferNumber: t.transferNumber,
        direction: 'incoming',
        counterpartyShopName: t.sourceShopName,
        status: 'completed',
        dateYmd,
        timestampIso,
        operatorUserId: operatorId,
        operatorUserName: operatorName,
        totalItems: t.items.length,
        totalUnits: units,
        costValue: costVal,
        retailValue: retailVal,
        itemsSummary: t.items
          .slice(0, 2)
          .map((i) => `${i.productName} (${i.quantity})`)
          .join(', ') + (t.items.length > 2 ? ` +${t.items.length - 2} more` : ''),
      });
    }
  }

  entries.sort((a, b) => b.timestampIso.localeCompare(a.timestampIso));

  return {
    entries,
    outgoingCount,
    outgoingUnits,
    outgoingCostValue,
    outgoingRetailValue,
    incomingCount,
    incomingUnits,
    incomingCostValue,
    incomingRetailValue,
    netUnitsDelta: incomingUnits - outgoingUnits,
  };
}
