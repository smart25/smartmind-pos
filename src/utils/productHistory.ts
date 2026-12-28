import {
  Product,
  ProductTransfer,
  SaleTransaction,
  StockAdjustment,
} from '../types/pos';
import { formatAdjustmentTypeLabel } from './posCalculations';

export type ProductHistoryPeriod = 'all' | 'today' | '7d' | '30d';

export type ProductHistoryEventKind =
  | 'created'
  | 'restock'
  | 'add_stock'
  | 'damage_spoilage'
  | 'return_in'
  | 'audit_correction'
  | 'price_change'
  | 'sale'
  | 'transfer_out'
  | 'transfer_in';

export interface ProductHistoryEvent {
  id: string;
  kind: ProductHistoryEventKind;
  title: string;
  subtitle?: string;
  timestamp: string;
  quantityDelta?: number;
  resultingQuantity?: number;
  amount?: number;
  performedByName: string;
}

export interface ProductHistoryResult {
  unitsSold: number;
  totalSalesValue: number;
  unitsDamaged: number;
  damagedValue: number;
  unitsRestocked: number;
  events: ProductHistoryEvent[];
}

function addDaysYmd(baseYmd: string, offsetDays: number): string {
  const [y, m, d] = baseYmd.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, (d || 1) + offsetDays);
  const yy = dt.getFullYear();
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const dd = String(dt.getDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

function isTimestampInPeriod(
  ts: string,
  period: ProductHistoryPeriod,
  todayYmd: string
): boolean {
  if (period === 'all') return true;
  const datePart = (ts || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) return false;
  if (period === 'today') return datePart === todayYmd;
  const startYmd =
    period === '7d' ? addDaysYmd(todayYmd, -6) : addDaysYmd(todayYmd, -29);
  return datePart >= startYmd && datePart <= todayYmd;
}

export function buildProductHistory(params: {
  product: Product;
  adjustments: StockAdjustment[];
  sales: SaleTransaction[];
  transfers: ProductTransfer[];
  shopId: string;
  period: ProductHistoryPeriod;
  todayYmd: string;
  currencySymbol: string;
}): ProductHistoryResult {
  const { product, adjustments, sales, transfers, shopId, period, todayYmd } =
    params;
  const unitLabel = product.unit || 'Unit';
  const collected: ProductHistoryEvent[] = [];
  let hasCreationEvent = false;

  // 1. Operational stock adjustments (excluding sale_deduction, since sales come from receipts)
  for (const adj of adjustments) {
    if (adj.productId !== product.id || adj.type === 'sale_deduction') continue;

    if (
      adj.type === 'audit_correction' &&
      adj.quantityDelta === 0 &&
      /price/i.test(adj.reason || '')
    ) {
      collected.push({
        id: `adj-${adj.id}`,
        kind: 'price_change',
        title: 'Price Updated',
        subtitle: adj.reason,
        timestamp: adj.createdAt,
        performedByName: adj.performedByName || 'Unknown Staff',
      });
      continue;
    }

    if (/^Product created/i.test(adj.reason || '')) {
      hasCreationEvent = true;
      collected.push({
        id: `adj-${adj.id}`,
        kind: 'created',
        title:
          adj.quantityDelta > 0
            ? `Product Created (+${adj.quantityDelta} ${unitLabel})`
            : 'Product Created',
        subtitle: adj.reason,
        timestamp: adj.createdAt,
        quantityDelta: adj.quantityDelta,
        resultingQuantity: adj.newQuantity,
        performedByName: adj.performedByName || 'Unknown Staff',
      });
      continue;
    }

    let kind: ProductHistoryEventKind = 'audit_correction';
    let title = '';
    if (adj.type === 'restock') {
      kind = 'restock';
      title = `+${Math.abs(adj.quantityDelta)} ${unitLabel} Restocked`;
    } else if (adj.type === 'add_stock') {
      kind = 'add_stock';
      title = `+${Math.abs(adj.quantityDelta)} ${unitLabel} Added`;
    } else if (adj.type === 'damage_spoilage') {
      kind = 'damage_spoilage';
      title = `-${Math.abs(adj.quantityDelta)} ${unitLabel} Damaged / Spoiled`;
    } else if (adj.type === 'return_in') {
      kind = 'return_in';
      title = `+${Math.abs(adj.quantityDelta)} ${unitLabel} Returned`;
    } else if (/^Invoice /i.test(adj.reason || '')) {
      kind = 'audit_correction';
      title = `Issued via Invoice (-${Math.abs(adj.quantityDelta)} ${unitLabel})`;
    } else {
      kind = 'audit_correction';
      const sign = adj.quantityDelta > 0 ? '+' : '';
      title = `${formatAdjustmentTypeLabel(adj.type)} (${sign}${adj.quantityDelta} ${unitLabel})`;
    }

    collected.push({
      id: `adj-${adj.id}`,
      kind,
      title,
      subtitle: adj.reason,
      timestamp: adj.createdAt,
      quantityDelta: adj.quantityDelta,
      resultingQuantity: adj.newQuantity,
      performedByName: adj.performedByName || 'Unknown Staff',
    });
  }

  // 2. Sales transactions
  for (const sale of sales) {
    if (
      sale.shopId !== shopId ||
      sale.status === 'voided_demo' ||
      sale.status === 'refunded_demo'
    ) {
      continue;
    }
    for (const line of sale.items || []) {
      if (line.productId !== product.id) continue;
      collected.push({
        id: `sale-${sale.id}-${line.id}`,
        kind: 'sale',
        title: `Sold ${line.quantity} ${unitLabel}`,
        subtitle: `Receipt ${sale.receiptNumber} · ${(sale.paymentMethod || '').replace('_', ' ')}`,
        timestamp: sale.createdAt,
        quantityDelta: -Math.abs(line.quantity),
        amount: line.lineTotal,
        performedByName: sale.cashierName || 'Cashier',
      });
    }
  }

  // 3. Transfers (outgoing pending/completed, incoming completed)
  for (const tr of transfers) {
    const isOutgoing =
      tr.sourceShopId === shopId &&
      (tr.status === 'pending' || tr.status === 'completed');
    const isIncoming =
      tr.destinationShopId === shopId && tr.status === 'completed';
    if (!isOutgoing && !isIncoming) continue;

    for (const item of tr.items || []) {
      if (item.productId !== product.id) continue;
      if (isOutgoing) {
        collected.push({
          id: `tr-out-${tr.id}-${item.productId}`,
          kind: 'transfer_out',
          title: `Transferred Out (-${item.quantity} ${unitLabel})`,
          subtitle: `To ${tr.destinationShopName} (${tr.transferNumber})`,
          timestamp: tr.initiatedAt,
          quantityDelta: -Math.abs(item.quantity),
          performedByName: tr.initiatedByUserName || 'Staff',
        });
      }
      if (isIncoming) {
        collected.push({
          id: `tr-in-${tr.id}-${item.productId}`,
          kind: 'transfer_in',
          title: `Transferred In (+${item.quantity} ${unitLabel})`,
          subtitle: `From ${tr.sourceShopName} (${tr.transferNumber})`,
          timestamp: tr.confirmedAt || tr.initiatedAt,
          quantityDelta: Math.abs(item.quantity),
          performedByName:
            tr.confirmedByUserName || tr.initiatedByUserName || 'Staff',
        });
      }
    }
  }

  // 4. Fallback creation record for legacy products without an opening adjustment
  if (!hasCreationEvent && product.createdAt) {
    collected.push({
      id: `created-fallback-${product.id}`,
      kind: 'created',
      title: 'Product Added to Catalogue',
      timestamp: product.createdAt,
      performedByName: 'System Record',
    });
  }

  // Filter by selected period
  const events = collected
    .filter((ev) => isTimestampInPeriod(ev.timestamp, period, todayYmd))
    .sort((a, b) => (b.timestamp || '').localeCompare(a.timestamp || ''));

  // Compute summary totals from filtered events
  let unitsSold = 0;
  let totalSalesValue = 0;
  let unitsDamaged = 0;
  let unitsRestocked = 0;

  for (const ev of events) {
    if (ev.kind === 'sale') {
      unitsSold += Math.abs(ev.quantityDelta || 0);
      totalSalesValue += ev.amount || 0;
    } else if (ev.kind === 'damage_spoilage') {
      unitsDamaged += Math.abs(ev.quantityDelta || 0);
    } else if (
      (ev.kind === 'restock' ||
        ev.kind === 'add_stock' ||
        ev.kind === 'created' ||
        ev.kind === 'transfer_in') &&
      (ev.quantityDelta || 0) > 0
    ) {
      unitsRestocked += ev.quantityDelta || 0;
    }
  }

  const damagedValue = unitsDamaged * (product.costPrice || 0);

  return {
    unitsSold,
    totalSalesValue,
    unitsDamaged,
    damagedValue,
    unitsRestocked,
    events,
  };
}
