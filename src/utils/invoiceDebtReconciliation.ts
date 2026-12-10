import type {
  DebtCustomer,
  DebtTransaction,
  Invoice,
  InvoicePaymentRecord,
  User,
} from '../types/pos';
import { applyDebtTransaction, formatPosTimestamp } from './posCalculations';

/**
 * Single source of truth for the Debt Book reference of an invoice payment.
 * Used identically by handleRecordInvoicePayment AND the Debt Book reconciliation effect
 * so an invoice payment can NEVER be posted twice.
 */
export function buildCanonicalInvoicePaymentReference(
  invoiceNumber: string,
  payment: Pick<InvoicePaymentRecord, 'id' | 'paymentReference'>
): string {
  const manualRef = payment.paymentReference?.trim();
  if (manualRef) return manualRef;
  return `${invoiceNumber}-PMT-${payment.id}`;
}

/**
 * Reconciles shop invoices into customer Debt Book transactions idempotently.
 * - Matches exact canonical references (`paymentReference` or `${invoiceNumber}-PMT-${pmt.id}`).
 * - Also recognizes legacy mismatched references (`${invoiceNumber}-PMT-<digits>` without `pmt-`)
 *   created before this fix so existing invoices never duplicate on reload.
 */
export function reconcileShopInvoicesToDebtBook(params: {
  shopId: string;
  businessId: string;
  invoices: Invoice[];
  debtCustomers: DebtCustomer[];
  debtTransactions: DebtTransaction[];
  currentUser: User;
}): {
  hadUpdates: boolean;
  updatedCustomers: DebtCustomer[];
  changedCustomers: DebtCustomer[];
  newTransactions: DebtTransaction[];
} {
  const {
    shopId,
    businessId,
    invoices,
    debtCustomers,
    debtTransactions,
    currentUser,
  } = params;

  const shopTxs = debtTransactions.filter(
    (t) => t.shopId === shopId && t.businessId === businessId
  );
  const recordedRefs = new Set(
    shopTxs.map((t) => t.reference?.trim()).filter(Boolean) as string[]
  );

  // Track existing deposit transactions per invoice prefix so legacy mismatched
  // references (`INV-...-PMT-123456` instead of `INV-...-PMT-pmt-123456`) are counted once.
  const unmatchedDepositTxsByInvoice = new Map<string, DebtTransaction[]>();
  for (const tx of shopTxs) {
    if (tx.type !== 'deposit' || !tx.reference) continue;
    const ref = tx.reference.trim();
    const pmtIdx = ref.indexOf('-PMT-');
    if (pmtIdx > 0) {
      const invNum = ref.slice(0, pmtIdx);
      const list = unmatchedDepositTxsByInvoice.get(invNum) || [];
      list.push(tx);
      unmatchedDepositTxsByInvoice.set(invNum, list);
    }
  }

  let hadUpdates = false;
  let currentCustomers = [...debtCustomers];
  const changedCustomerIds = new Set<string>();
  const newTransactions: DebtTransaction[] = [];

  const shopInvs = invoices.filter(
    (inv) => inv.shopId === shopId && inv.businessId === businessId
  );

  for (const inv of shopInvs) {
    if (inv.totalAmount <= 0) continue;

    let targetCust = currentCustomers.find(
      (c) =>
        c.shopId === shopId &&
        c.businessId === businessId &&
        (c.id === inv.customerId ||
          (c.phone &&
            inv.customerPhone &&
            c.phone.trim() === inv.customerPhone.trim()) ||
          (c.fullName &&
            inv.customerName &&
            c.fullName.trim().toLowerCase() === inv.customerName.trim().toLowerCase()))
    );

    if (!targetCust) continue;

    // 1. Ensure invoice credit entry exists
    if (!recordedRefs.has(inv.invoiceNumber)) {
      const { updatedCustomer, transaction } = applyDebtTransaction(
        targetCust,
        'credit',
        inv.totalAmount,
        {
          reference: inv.invoiceNumber,
          notes: `Invoice ${inv.invoiceNumber} issued`,
          user: currentUser,
          timestampIso: inv.createdAt || formatPosTimestamp(),
        }
      );
      targetCust = updatedCustomer;
      currentCustomers = currentCustomers.map((c) =>
        c.id === targetCust!.id ? targetCust! : c
      );
      changedCustomerIds.add(targetCust.id);
      newTransactions.push(transaction);
      recordedRefs.add(inv.invoiceNumber);
      hadUpdates = true;
    }

    // 2. Ensure each recorded invoice payment exists ONCE
    if (inv.payments && inv.payments.length > 0) {
      const legacyPool = unmatchedDepositTxsByInvoice.get(inv.invoiceNumber) || [];

      for (const pmt of inv.payments) {
        if (pmt.amount <= 0) continue;
        const canonicalRef = buildCanonicalInvoicePaymentReference(
          inv.invoiceNumber,
          pmt
        );

        // Already recorded under the exact canonical reference
        if (recordedRefs.has(canonicalRef)) {
          const exactIdx = legacyPool.findIndex(
            (tx) => tx.reference?.trim() === canonicalRef
          );
          if (exactIdx >= 0) legacyPool.splice(exactIdx, 1);
          continue;
        }

        // Already recorded under a legacy mismatched reference (same invoice prefix & same amount)
        const legacyIdx = legacyPool.findIndex(
          (tx) =>
            tx.customerId === targetCust!.id &&
            Math.abs(tx.amount - pmt.amount) < 0.01
        );
        if (legacyIdx >= 0) {
          legacyPool.splice(legacyIdx, 1);
          recordedRefs.add(canonicalRef);
          continue;
        }

        const { updatedCustomer, transaction } = applyDebtTransaction(
          targetCust,
          'deposit',
          pmt.amount,
          {
            paymentMethod: pmt.paymentMethod,
            reference: canonicalRef,
            notes: pmt.notes || `Payment for invoice ${inv.invoiceNumber}`,
            user: currentUser,
            timestampIso: pmt.recordedAt || formatPosTimestamp(),
          }
        );
        targetCust = updatedCustomer;
        currentCustomers = currentCustomers.map((c) =>
          c.id === targetCust!.id ? targetCust! : c
        );
        changedCustomerIds.add(targetCust.id);
        newTransactions.push(transaction);
        recordedRefs.add(canonicalRef);
        hadUpdates = true;
      }
    } else if (inv.amountPaid > 0) {
      const pmtRef = `${inv.invoiceNumber}-PMT-INITIAL`;
      const legacyPool = unmatchedDepositTxsByInvoice.get(inv.invoiceNumber) || [];
      const alreadyHasInitial =
        recordedRefs.has(pmtRef) ||
        legacyPool.some(
          (tx) =>
            tx.customerId === targetCust!.id &&
            Math.abs(tx.amount - inv.amountPaid) < 0.01
        );

      if (!alreadyHasInitial) {
        const { updatedCustomer, transaction } = applyDebtTransaction(
          targetCust,
          'deposit',
          inv.amountPaid,
          {
            reference: pmtRef,
            notes: `Initial payment for invoice ${inv.invoiceNumber}`,
            user: currentUser,
            timestampIso: inv.createdAt || formatPosTimestamp(),
          }
        );
        targetCust = updatedCustomer;
        currentCustomers = currentCustomers.map((c) =>
          c.id === targetCust!.id ? targetCust! : c
        );
        changedCustomerIds.add(targetCust.id);
        newTransactions.push(transaction);
        recordedRefs.add(pmtRef);
        hadUpdates = true;
      }
    }
  }

  return {
    hadUpdates,
    updatedCustomers: currentCustomers,
    changedCustomers: currentCustomers.filter((c) => changedCustomerIds.has(c.id)),
    newTransactions,
  };
}
