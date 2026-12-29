import { Business, Shop, SaleTransaction, User } from '../types/pos';
import type { EndOfDayReportData } from './endOfDayReport';
import { formatReturnPolicyReceiptNote } from './returnWindowPolicy';
import {
  formatCurrency,
  getShopPrinterSettings,
  PosCustomerTab,
  calculateCartTotals,
} from './posCalculations';

export interface EffectivePrinterResolution {
  printerName: string;
  format: 'thermal-80mm' | 'thermal-58mm' | 'A4';
  mode: 'thermal' | 'a4';
  isAssigned: boolean;
}

/**
 * Escapes characters for HTML injection safety.
 */
function escapeHtml(value: unknown): string {
  if (value === undefined || value === null) return '';
  return String(value).replace(/[&<>"']/g, (character) => {
    const map: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    };
    return map[character] || character;
  });
}

/**
 * Resolves the active target printer name and page format configured for a given shop.
 */
export function resolveEffectivePrinter(
  shop?: Shop | null,
  overrideMode?: 'thermal' | 'a4'
): EffectivePrinterResolution {
  const settings = getShopPrinterSettings(shop);
  const mode = overrideMode || settings.receiptPrinterMode || 'thermal';
  const isA4 = mode === 'a4';

  let assignedName = isA4
    ? settings.a4PrinterId || settings.defaultPrinterId
    : settings.receiptPrinterId || settings.defaultPrinterId;

  if (!assignedName || !assignedName.trim()) {
    assignedName = settings.defaultPrinterId || settings.receiptPrinterId || settings.a4PrinterId || '';
  }

  const format: 'thermal-80mm' | 'thermal-58mm' | 'A4' = isA4
    ? 'A4'
    : settings.thermalPaperWidth === '58mm'
    ? 'thermal-58mm'
    : 'thermal-80mm';

  return {
    printerName: assignedName?.trim() || 'XP-80C',
    format,
    mode,
    isAssigned: Boolean(assignedName && assignedName.trim()),
  };
}

/**
 * Generates an ESC/POS or A4 HTML document string for a completed sale or reprint.
 */
export function generateSaleReceiptHtml(options: {
  sale: SaleTransaction;
  shop: Shop;
  business: Business;
  isDuplicate?: boolean;
  paperWidth?: '80mm' | '58mm';
}): string {
  const { sale, shop, business, isDuplicate = false } = options;
  const settings = getShopPrinterSettings(shop);
  const isA4 = settings.receiptPrinterMode === 'a4';
  const symbol = business.currencySymbol || '₦';
  const paperWidth = options.paperWidth || settings.thermalPaperWidth || '80mm';

  const shopName = escapeHtml(shop.name || business.name || 'SmartMind POS');
  const shopAddress = escapeHtml(shop.address || '');
  const shopPhone = escapeHtml(shop.phone || '');
  const businessName = escapeHtml(business.name || '');
  const cashier = escapeHtml(sale.cashierName || 'Cashier');
  const terminal = escapeHtml(sale.terminalId || shop.terminalId || 'POS-01');
  const receiptNo = escapeHtml(sale.receiptNumber || sale.id);
  const dateFormatted = escapeHtml(sale.createdAt || new Date().toLocaleString());
  const footerNote = escapeHtml(shop.receiptFooterNote || 'Thank you for your patronage!');
  const returnPolicyText = formatReturnPolicyReceiptNote(
    shop.returnWindowDays,
    shop.printReturnPolicyOnReceipt
  );
  const returnPolicyHtml = returnPolicyText
    ? `<div style="margin-top: 3px; font-weight: 600;">${escapeHtml(returnPolicyText)}</div>`
    : '';

  let paymentLabel = sale.paymentMethod.replace(/_/g, ' ').toUpperCase();
  if (sale.paymentMethod === 'credit') {
    paymentLabel = 'CREDIT (DEBT BOOK)';
  } else if (sale.paymentMethod === 'pos_card') {
    paymentLabel = 'POS CARD';
  } else if (sale.paymentMethod === 'cash') {
    paymentLabel = 'CASH';
  } else if (sale.paymentMethod === 'bank_transfer') {
    paymentLabel = 'BANK TRANSFER';
  } else if (sale.paymentMethod === 'split_payment') {
    paymentLabel = 'SPLIT PAYMENT';
  }

  if (isA4) {
    return `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<title>Receipt ${receiptNo}</title>
<style>
  @page { size: A4; margin: 15mm; }
  body {
    font-family: Arial, sans-serif;
    color: #222;
    font-size: 12px;
    line-height: 1.4;
    margin: 0;
    padding: 0;
  }
  .header { text-align: center; border-bottom: 2px solid #333; padding-bottom: 12px; margin-bottom: 16px; }
  .title { font-size: 20px; font-weight: bold; margin: 0 0 4px; }
  .subtitle { font-size: 13px; color: #555; margin: 0 0 4px; }
  .meta-grid { display: flex; justify-content: space-between; margin-bottom: 16px; font-size: 12px; }
  .watermark { background: #fee2e2; color: #991b1b; padding: 6px; text-align: center; font-weight: bold; margin-bottom: 12px; border: 1px solid #f87171; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 16px; }
  th, td { border-bottom: 1px solid #ddd; padding: 8px 6px; text-align: left; }
  th { background: #f8fafc; font-weight: bold; }
  .right { text-align: right; }
  .center { text-align: center; }
  .bold { font-weight: bold; }
  .totals-row td { font-size: 14px; font-weight: bold; border-top: 2px solid #333; border-bottom: 2px solid #333; }
  .footer { text-align: center; font-size: 11px; color: #666; margin-top: 24px; border-top: 1px dashed #ccc; padding-top: 12px; }
</style>
</head>
<body>
  <div class="header">
    <div class="title">${businessName}</div>
    ${businessName !== shopName ? `<div class="subtitle">${shopName}</div>` : ''}
    <div class="subtitle">${shopAddress}${shopPhone ? ` · Tel: ${shopPhone}` : ''}</div>
  </div>

  ${isDuplicate ? '<div class="watermark">*** DUPLICATE RECEIPT COPY ***</div>' : ''}

  <div class="meta-grid">
    <div>
      <div><strong>Receipt #:</strong> ${receiptNo}</div>
      <div><strong>Date:</strong> ${dateFormatted}</div>
      <div><strong>Terminal:</strong> ${terminal}</div>
    </div>
    <div class="right">
      <div><strong>Cashier:</strong> ${cashier}</div>
      <div><strong>Payment:</strong> ${paymentLabel}</div>
      ${sale.paymentReference ? `<div><strong>Ref:</strong> ${escapeHtml(sale.paymentReference)}</div>` : ''}
      ${sale.creditCustomerName ? `<div><strong>Customer:</strong> ${escapeHtml(sale.creditCustomerName)}</div>` : ''}
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th>Item Description</th>
        <th class="center">Qty</th>
        <th class="right">Unit Price</th>
        <th class="right">Total</th>
      </tr>
    </thead>
    <tbody>
      ${sale.items.map((line) => `
        <tr>
          <td>
            <div class="bold">${escapeHtml(line.productName)}</div>
            ${line.sku ? `<div style="font-size: 10px; color: #666;">SKU: ${escapeHtml(line.sku)}</div>` : ''}
          </td>
          <td class="center">${line.quantity}</td>
          <td class="right">${formatCurrency(line.unitPrice, symbol)}</td>
          <td class="right bold">${formatCurrency(line.lineTotal, symbol)}</td>
        </tr>
      `).join('')}
    </tbody>
    <tfoot>
      <tr>
        <td colspan="3" class="right">Subtotal:</td>
        <td class="right">${formatCurrency(sale.subtotal, symbol)}</td>
      </tr>
      ${sale.discountAmount > 0 ? `
      <tr>
        <td colspan="3" class="right">Discount:</td>
        <td class="right">-${formatCurrency(sale.discountAmount, symbol)}</td>
      </tr>` : ''}
      ${(sale.vipSurchargeAmount || 0) > 0 ? `
      <tr>
        <td colspan="3" class="right">VIP Charge (${sale.vipSurchargePercent || 0}%):</td>
        <td class="right">${formatCurrency(sale.vipSurchargeAmount || 0, symbol)}</td>
      </tr>` : ''}
      ${sale.taxAmount > 0 && shop.printVatOnReceipt !== false && (sale.taxRatePercent || 0) > 0 ? `
      <tr>
        <td colspan="3" class="right">Tax / VAT (${sale.taxRatePercent}%):</td>
        <td class="right">${formatCurrency(sale.taxAmount, symbol)}</td>
      </tr>` : ''}
      <tr class="totals-row">
        <td colspan="3" class="right">TOTAL PAYABLE:</td>
        <td class="right">${formatCurrency(sale.totalAmount, symbol)}</td>
      </tr>
      ${sale.paymentMethod === 'cash' ? `
      <tr>
        <td colspan="3" class="right">Amount Tendered:</td>
        <td class="right">${formatCurrency(sale.amountTendered, symbol)}</td>
      </tr>
      <tr>
        <td colspan="3" class="right">Change Due:</td>
        <td class="right bold">${formatCurrency(sale.changeDue, symbol)}</td>
      </tr>` : ''}
    </tfoot>
  </table>

  <div class="footer">
    <div>${footerNote}</div>
    ${returnPolicyHtml}
    <div style="margin-top: 4px;">SmartMind POS · Official Customer Receipt</div>
  </div>
</body>
</html>`;
  }

  // Thermal continuous roll layout (80mm / 58mm)
  const rollWidth = paperWidth === '58mm' ? '48mm' : '72mm';

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<title>Receipt ${receiptNo}</title>
<style>
  @page {
    margin: 2mm 1.5mm;
    size: auto;
  }
  @media print {
    body {
      width: 100% !important;
      margin: 0 !important;
      padding: 0 !important;
    }
  }
  body {
    width: ${rollWidth};
    margin: 0 auto;
    font-family: Arial, 'Segoe UI', Tahoma, sans-serif;
    font-size: 11.5px;
    font-weight: 600;
    line-height: 1.3;
    color: #000;
    background: #fff;
    -webkit-print-color-adjust: exact;
  }
  .center { text-align: center; }
  .right { text-align: right; }
  .bold { font-weight: 700; }
  .store-title {
    font-size: 14px;
    font-weight: 800;
    text-transform: uppercase;
    margin-bottom: 2px;
  }
  .store-sub {
    font-size: 10.5px;
    font-weight: 600;
    color: #000;
    margin-bottom: 2px;
  }
  .line {
    border-top: 1px dashed #000;
    margin: 5px 0;
  }
  .double-line {
    border-top: 2px dashed #000;
    margin: 6px 0;
  }
  .meta-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 10.5px;
    margin-bottom: 4px;
  }
  .meta-table td {
    padding: 1.5px 0;
  }
  .items-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 11px;
  }
  .items-table td {
    padding: 2px 0;
    vertical-align: top;
  }
  .totals-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 11px;
    margin-top: 4px;
  }
  .totals-table td {
    padding: 1.5px 0;
  }
  .grand-total td {
    font-size: 13px;
    font-weight: bold;
    padding: 4px 0;
    border-top: 1px solid #000;
    border-bottom: 1px solid #000;
  }
  .watermark {
    text-align: center;
    font-weight: bold;
    font-size: 11px;
    padding: 3px 0;
    margin: 4px 0;
    border: 1px solid #000;
  }
  .footer {
    text-align: center;
    font-size: 10px;
    margin-top: 6px;
    line-height: 1.3;
  }
  .paper-feed {
    height: 12mm;
  }
</style>
</head>
<body>
  <div class="center store-title">${shopName}</div>
  ${businessName && businessName !== shopName ? `<div class="center store-sub">${businessName}</div>` : ''}
  ${shopAddress ? `<div class="center store-sub">${shopAddress}</div>` : ''}
  ${shopPhone ? `<div class="center store-sub">Tel: ${shopPhone}</div>` : ''}

  ${isDuplicate ? '<div class="watermark">*** DUPLICATE RECEIPT ***</div>' : ''}

  <div class="line"></div>

  <table class="meta-table">
    <tr>
      <td><strong>Receipt #:</strong></td>
      <td class="right bold">${receiptNo}</td>
    </tr>
    <tr>
      <td><strong>Date:</strong></td>
      <td class="right">${dateFormatted}</td>
    </tr>
    <tr>
      <td><strong>Cashier:</strong></td>
      <td class="right">${cashier}</td>
    </tr>
    <tr>
      <td><strong>Terminal:</strong></td>
      <td class="right">${terminal}</td>
    </tr>
    <tr>
      <td><strong>Payment:</strong></td>
      <td class="right bold">${paymentLabel}</td>
    </tr>
    ${sale.paymentReference ? `
    <tr>
      <td><strong>Ref:</strong></td>
      <td class="right">${escapeHtml(sale.paymentReference)}</td>
    </tr>` : ''}
    ${sale.creditCustomerName ? `
    <tr>
      <td><strong>Customer:</strong></td>
      <td class="right bold">${escapeHtml(sale.creditCustomerName)}${sale.creditCustomerPhone ? ` (${escapeHtml(sale.creditCustomerPhone)})` : ''}</td>
    </tr>` : ''}
  </table>

  <div class="line"></div>

  <table class="items-table">
    ${sale.items.map((line) => `
      <tr>
        <td colspan="2" class="bold">${escapeHtml(line.productName)}</td>
      </tr>
      <tr>
        <td style="padding-left: 6px; font-size: 10px; color: #333;">
          ${line.quantity} x ${formatCurrency(line.unitPrice, symbol)}
        </td>
        <td class="right bold">${formatCurrency(line.lineTotal, symbol)}</td>
      </tr>
    `).join('')}
  </table>

  <div class="line"></div>

  <table class="totals-table">
    <tr>
      <td>Subtotal:</td>
      <td class="right">${formatCurrency(sale.subtotal, symbol)}</td>
    </tr>
    ${sale.discountAmount > 0 ? `
    <tr>
      <td>Discount:</td>
      <td class="right">-${formatCurrency(sale.discountAmount, symbol)}</td>
    </tr>` : ''}
    ${(sale.vipSurchargeAmount || 0) > 0 ? `
    <tr>
      <td>VIP Charge (${sale.vipSurchargePercent || 0}%):</td>
      <td class="right">${formatCurrency(sale.vipSurchargeAmount || 0, symbol)}</td>
    </tr>` : ''}
    ${sale.taxAmount > 0 && shop.printVatOnReceipt !== false && (sale.taxRatePercent || 0) > 0 ? `
    <tr>
      <td>Tax / VAT (${sale.taxRatePercent}%):</td>
      <td class="right">${formatCurrency(sale.taxAmount, symbol)}</td>
    </tr>` : ''}
    <tr class="grand-total">
      <td>TOTAL:</td>
      <td class="right">${formatCurrency(sale.totalAmount, symbol)}</td>
    </tr>
    ${sale.paymentMethod === 'cash' ? `
    <tr>
      <td>Tendered:</td>
      <td class="right">${formatCurrency(sale.amountTendered, symbol)}</td>
    </tr>
    <tr>
      <td>Change Due:</td>
      <td class="right bold">${formatCurrency(sale.changeDue, symbol)}</td>
    </tr>` : ''}
  </table>

  <div class="double-line"></div>

  <div class="footer">
    <div>${footerNote}</div>
    ${returnPolicyHtml}
    <div style="margin-top: 3px; font-size: 9px; color: #555;">SmartMind POS · Retail System</div>
  </div>

  <!-- Cutter Feed Spacing -->
  <div class="paper-feed"></div>
</body>
</html>`;
}

export interface PrintSaleReceiptResult {
  success: boolean;
  printerName: string;
  failureReason?: string;
}

/**
 * Prints a sales receipt silently to the configured printer via Electron native API,
 * or gracefully triggers browser print preview if running in a generic browser.
 */
export async function printSaleReceipt(options: {
  sale: SaleTransaction;
  shop: Shop;
  business: Business;
  isDuplicate?: boolean;
  copies?: number;
  targetPrinterName?: string;
}): Promise<PrintSaleReceiptResult> {
  const { sale, shop, business, isDuplicate = false, copies = 1, targetPrinterName } = options;
  const effective = resolveEffectivePrinter(shop);
  const printerName = targetPrinterName || effective.printerName;
  const format = effective.format;

  const html = generateSaleReceiptHtml({
    sale,
    shop,
    business,
    isDuplicate,
    paperWidth: effective.mode === 'thermal' ? (effective.format === 'thermal-58mm' ? '58mm' : '80mm') : undefined,
  });

  const desktopApi = typeof window !== 'undefined' ? window.smartmindDesktopApi : undefined;

  if (desktopApi?.printDocument) {
    try {
      const result = await desktopApi.printDocument({
        printerName,
        format,
        html,
        copies,
      });

      return {
        success: result.success,
        printerName,
        failureReason: result.failureReason,
      };
    } catch (error) {
      return {
        success: false,
        printerName,
        failureReason: error instanceof Error ? error.message : 'Printing failed.',
      };
    }
  }

  // Fallback for standard browser when not running in Electron desktop app
  if (typeof window !== 'undefined' && window.print) {
    try {
      window.print();
      return {
        success: true,
        printerName: 'System Print Dialog',
      };
    } catch (error) {
      return {
        success: false,
        printerName: 'System Print Dialog',
        failureReason: error instanceof Error ? error.message : 'Print dialog was cancelled.',
      };
    }
  }

  return {
    success: false,
    printerName,
    failureReason: 'No printer interface available in this environment.',
  };
}

/**
 * Generates an Interim Bill / Pro-Forma Check HTML string for thermal or A4 printing
 * so a bar customer can review their running table bill before settlement.
 */
export function generateInterimTabBillHtml(options: {
  tab: PosCustomerTab;
  shop: Shop;
  business: Business;
  currentUser: User;
  paperWidth?: '80mm' | '58mm';
}): string {
  const { tab, shop, business, currentUser, paperWidth = '80mm' } = options;
  const symbol = business.currencySymbol || '₦';
  const discountVal = Math.max(0, parseFloat(tab.discountInput) || 0);
  const totals = calculateCartTotals(
    tab.cart,
    discountVal,
    tab.discountMode,
    shop.taxRatePercent
  );

  const rollWidth = paperWidth === '58mm' ? '48mm' : '72mm';
  const tableLabel = tab.tableIdentifier || tab.label;
  const serverLabel =
    tab.serverName || currentUser.fullName || currentUser.username || 'Bar Staff';
  const nowStr = new Date().toLocaleString('en-NG', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Interim Bill - ${escapeHtml(tableLabel)}</title>
  <style>
    @page {
      margin: 0;
      size: ${paperWidth} auto;
    }
    body {
      font-family: Arial, 'Segoe UI', Tahoma, sans-serif;
      font-size: ${paperWidth === '58mm' ? '11px' : '12px'};
      font-weight: 600;
      line-height: 1.35;
      color: #000;
      background: #fff;
      margin: 0;
      padding: 6px 8px;
      width: ${rollWidth};
      box-sizing: border-box;
      -webkit-print-color-adjust: exact;
    }
    .center { text-align: center; }
    .right { text-align: right; }
    .bold { font-weight: 700; }
    .divider {
      border-top: 1px dashed #000;
      margin: 6px 0;
    }
    .double-divider {
      border-top: 2px dashed #000;
      margin: 6px 0;
    }
    .banner {
      border: 1px solid #000;
      padding: 4px;
      margin: 4px 0;
      font-weight: bold;
      text-align: center;
      font-size: ${paperWidth === '58mm' ? '10px' : '11px'};
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin: 4px 0;
    }
    td {
      padding: 2px 0;
      vertical-align: top;
    }
    .item-qty {
      width: 18%;
      text-align: left;
    }
    .item-desc {
      width: 52%;
    }
    .item-amt {
      width: 30%;
      text-align: right;
    }
    .totals-row td {
      font-weight: bold;
      font-size: ${paperWidth === '58mm' ? '12px' : '13px'};
      padding-top: 4px;
    }
  </style>
</head>
<body>
  <div class="center">
    <div class="bold" style="font-size: 14px;">${escapeHtml(shop.name)}</div>
    ${shop.address ? `<div>${escapeHtml(shop.address)}</div>` : ''}
    ${shop.phone ? `<div>Tel: ${escapeHtml(shop.phone)}</div>` : ''}
  </div>

  <div class="banner">
    *** INTERIM BILL / PRO-FORMA ***<br/>
    NOT A FINAL TAX RECEIPT
  </div>

  <div style="font-size: 11px;">
    <div><strong>TABLE / TAB:</strong> ${escapeHtml(tableLabel)}</div>
    <div><strong>SERVER / WAITER:</strong> ${escapeHtml(serverLabel)}</div>
    <div><strong>OPENED:</strong> ${escapeHtml(tab.createdAt)}</div>
    <div><strong>PRINTED:</strong> ${escapeHtml(nowStr)}</div>
    ${tab.customerNote ? `<div><strong>NOTE:</strong> ${escapeHtml(tab.customerNote)}</div>` : ''}
  </div>

  <div class="divider"></div>

  <table>
    <thead>
      <tr style="border-bottom: 1px solid #000; font-weight: bold;">
        <td class="item-qty">QTY</td>
        <td class="item-desc">ITEM</td>
        <td class="item-amt">TOTAL</td>
      </tr>
    </thead>
    <tbody>
      ${tab.cart.map((item) => {
        const itemLineTotal = item.product.sellingPrice * item.quantity;
        const isDispatched = (item.dispatchedQuantity || 0) >= item.quantity;
        return `
        <tr>
          <td class="item-qty bold">${item.quantity}x</td>
          <td class="item-desc">
            <div class="bold">${escapeHtml(item.product.name)}</div>
            <div style="font-size: 10.5px; font-weight: 600; color: #000;">@ ${formatCurrency(item.product.sellingPrice, symbol)} ${isDispatched ? '✓' : '(pending)'}</div>
          </td>
          <td class="item-amt bold">${formatCurrency(itemLineTotal, symbol)}</td>
        </tr>`;
      }).join('')}
    </tbody>
  </table>

  <div class="divider"></div>

  <table>
    <tr>
      <td class="right">Subtotal (${totals.itemCount} item${totals.itemCount === 1 ? '' : 's'}):</td>
      <td class="right bold">${formatCurrency(totals.subtotal, symbol)}</td>
    </tr>
    ${totals.discountAmount > 0 ? `
    <tr>
      <td class="right">Discount:</td>
      <td class="right">-${formatCurrency(totals.discountAmount, symbol)}</td>
    </tr>` : ''}
    ${totals.taxAmount > 0 && shop.printVatOnReceipt !== false && (shop.taxRatePercent || 0) > 0 ? `
    <tr>
      <td class="right">VAT (${shop.taxRatePercent}%):</td>
      <td class="right">${formatCurrency(totals.taxAmount, symbol)}</td>
    </tr>` : ''}
    <tr class="totals-row">
      <td class="right">CURRENT TOTAL:</td>
      <td class="right">${formatCurrency(totals.totalAmount, symbol)}</td>
    </tr>
  </table>

  <div class="double-divider"></div>

  <div class="center" style="font-size: 10.5px; font-weight: 600; color: #000;">
    <p style="margin: 2px 0;">PLEASE VERIFY ALL ITEMS AT TABLE</p>
    <p style="margin: 2px 0; font-weight: 700;">PAYMENT DUE UPON SERVICE COMPLETION</p>
    <p style="margin: 4px 0 0 0; font-weight: 600; color: #000;">SmartMind POS · Bar &amp; Table Management</p>
  </div>
</body>
</html>`;
}

/**
 * Prints an interim bill to the configured receipt printer for customer table verification.
 */
export async function printInterimTabBill(options: {
  tab: PosCustomerTab;
  shop: Shop;
  business: Business;
  currentUser: User;
  targetPrinterName?: string;
}): Promise<PrintSaleReceiptResult> {
  const { tab, shop, business, currentUser, targetPrinterName } = options;
  const effective = resolveEffectivePrinter(shop);
  const printerName = targetPrinterName || effective.printerName;
  const format = effective.format;

  const html = generateInterimTabBillHtml({
    tab,
    shop,
    business,
    currentUser,
    paperWidth: effective.mode === 'thermal' ? (effective.format === 'thermal-58mm' ? '58mm' : '80mm') : '80mm',
  });

  const desktopApi = typeof window !== 'undefined' ? window.smartmindDesktopApi : undefined;

  if (desktopApi?.printDocument) {
    try {
      const result = await desktopApi.printDocument({
        printerName,
        format,
        html,
        copies: 1,
      });

      return {
        success: result.success,
        printerName,
        failureReason: result.failureReason,
      };
    } catch (error) {
      return {
        success: false,
        printerName,
        failureReason: error instanceof Error ? error.message : 'Printing interim bill failed.',
      };
    }
  }

  // Web fallback: open print window
  if (typeof window !== 'undefined') {
    try {
      const printWin = window.open('', '_blank', 'width=420,height=600');
      if (printWin) {
        printWin.document.open();
        printWin.document.write(html);
        printWin.document.close();
        printWin.focus();
        setTimeout(() => {
          printWin.print();
        }, 300);
        return {
          success: true,
          printerName: 'Browser Print Preview',
        };
      }
    } catch (error) {
      return {
        success: false,
        printerName: 'Browser Window',
        failureReason: error instanceof Error ? error.message : 'Popup window blocked.',
      };
    }
  }

  return {
    success: false,
    printerName,
    failureReason: 'No printer interface available.',
  };
}

export interface KitchenOrderItem {
  name: string;
  quantity: number;
  unit?: string;
  categoryName?: string;
}

/**
 * Filters cart items to only those belonging to the shop's selected kitchen categories.
 * Matches case-insensitively by categoryName. Returns [] if no kitchen categories are configured.
 */
export function filterKitchenCartItems(
  items: Array<{
    product: { name: string; unit?: string; categoryName?: string };
    quantity: number;
  }>,
  kitchenCategoryNames?: string[]
): KitchenOrderItem[] {
  if (!Array.isArray(kitchenCategoryNames) || kitchenCategoryNames.length === 0) {
    return [];
  }
  const normalizedSet = new Set(
    kitchenCategoryNames
      .map((c) => String(c || '').trim().toLowerCase())
      .filter(Boolean)
  );
  if (normalizedSet.size === 0) return [];

  const matched: KitchenOrderItem[] = [];
  for (const item of items) {
    if (!item || item.quantity <= 0) continue;
    const cat = String(item.product.categoryName || '').trim().toLowerCase();
    if (cat && normalizedSet.has(cat)) {
      matched.push({
        name: item.product.name,
        quantity: item.quantity,
        unit: item.product.unit,
        categoryName: item.product.categoryName,
      });
    }
  }
  return matched;
}

/**
 * Generates a bold, chef-friendly Kitchen Order Ticket (KOT) thermal slip HTML
 * containing ONLY kitchen items (no prices, no non-kitchen drinks) and any Kitchen Note.
 */
export function generateKitchenOrderTicketHtml(options: {
  shop: Shop;
  business: Business;
  orderNumber: string;
  tableOrCustomerLabel: string;
  waiterName: string;
  isVip?: boolean;
  items: KitchenOrderItem[];
  kitchenNote?: string;
  roundLabel?: string;
  paperWidth?: '80mm' | '58mm';
}): string {
  const {
    shop,
    orderNumber,
    tableOrCustomerLabel,
    waiterName,
    isVip,
    items,
    kitchenNote,
    roundLabel,
    paperWidth = '80mm',
  } = options;

  const rollWidth = paperWidth === '58mm' ? '48mm' : '72mm';
  const nowStr = new Date().toLocaleString('en-NG', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });
  const cleanNote = (kitchenNote || '').trim();

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Kitchen Order - ${escapeHtml(orderNumber)}</title>
  <style>
    @page {
      margin: 0;
      size: ${paperWidth} auto;
    }
    body {
      font-family: Arial, 'Segoe UI', Tahoma, sans-serif;
      font-size: ${paperWidth === '58mm' ? '12px' : '13px'};
      font-weight: 700;
      line-height: 1.35;
      color: #000000;
      background: #ffffff;
      width: ${rollWidth};
      margin: 0 auto;
      padding: 4mm 2mm;
      -webkit-print-color-adjust: exact;
    }
    .header {
      text-align: center;
      border-bottom: 2px solid #000000;
      padding-bottom: 6px;
      margin-bottom: 8px;
    }
    .kot-title {
      font-size: ${paperWidth === '58mm' ? '15px' : '17px'};
      font-weight: 900;
      letter-spacing: 1px;
      margin: 0;
    }
    .vip-badge {
      display: inline-block;
      margin-top: 4px;
      padding: 2px 8px;
      border: 2px solid #000000;
      font-size: 12px;
      font-weight: 900;
      letter-spacing: 1px;
    }
    .meta {
      font-size: ${paperWidth === '58mm' ? '11px' : '12px'};
      margin-bottom: 8px;
      border-bottom: 1px dashed #000000;
      padding-bottom: 6px;
    }
    .meta div {
      margin-bottom: 2px;
    }
    .items-table {
      width: 100%;
      border-collapse: collapse;
      margin-bottom: 8px;
    }
    .items-table th {
      text-align: left;
      border-bottom: 1.5px solid #000000;
      padding: 3px 0;
      font-size: 11px;
      text-transform: uppercase;
    }
    .items-table td {
      padding: 5px 0;
      border-bottom: 1px dotted #000000;
      vertical-align: top;
      font-size: ${paperWidth === '58mm' ? '13px' : '14px'};
      font-weight: 800;
    }
    .qty-col {
      width: 38px;
      font-family: 'Courier New', Courier, monospace;
      font-size: ${paperWidth === '58mm' ? '14px' : '16px'};
      font-weight: 900;
    }
    .note-box {
      border: 2px solid #000000;
      padding: 6px;
      margin-top: 8px;
      font-size: 12px;
    }
    .note-label {
      font-size: 10px;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      margin-bottom: 2px;
    }
    .footer {
      text-align: center;
      margin-top: 10px;
      padding-top: 6px;
      border-top: 1px dashed #000000;
      font-size: 10px;
    }
  </style>
</head>
<body>
  <div class="header">
    <div class="kot-title">*** KITCHEN ORDER ***</div>
    <div style="font-size: 11px; margin-top: 2px;">${escapeHtml(shop.name)} (${escapeHtml(shop.code)})</div>
    ${isVip ? '<div class="vip-badge">VIP SECTION</div>' : ''}
  </div>

  <div class="meta">
    <div><strong>Order #:</strong> ${escapeHtml(orderNumber)}${roundLabel ? ` · ${escapeHtml(roundLabel)}` : ''}</div>
    <div><strong>Table / Customer:</strong> ${escapeHtml(tableOrCustomerLabel)}</div>
    <div><strong>Waiter / Cashier:</strong> ${escapeHtml(waiterName)}</div>
    <div><strong>Time:</strong> ${escapeHtml(nowStr)}</div>
  </div>

  <table class="items-table">
    <thead>
      <tr>
        <th class="qty-col">Qty</th>
        <th>Kitchen Item</th>
      </tr>
    </thead>
    <tbody>
      ${items
        .map(
          (it) => `
        <tr>
          <td class="qty-col">${it.quantity}x</td>
          <td>${escapeHtml(it.name)}</td>
        </tr>`
        )
        .join('')}
    </tbody>
  </table>

  ${
    cleanNote
      ? `<div class="note-box">
           <div class="note-label">Kitchen Preparation Note:</div>
           <div>${escapeHtml(cleanNote)}</div>
         </div>`
      : ''
  }

  <div class="footer">
    KITCHEN COPY — NOT A CUSTOMER RECEIPT
  </div>
</body>
</html>`;
}

/**
 * Prints a Kitchen Order Ticket (KOT) either to the dedicated Kitchen Printer
 * (LAN/Network or 2nd USB printer configured in Printer Settings) or to the
 * shop's standard counter receipt printer.
 */
export async function printKitchenOrderTicket(options: {
  shop: Shop;
  business: Business;
  orderNumber: string;
  tableOrCustomerLabel: string;
  waiterName: string;
  isVip?: boolean;
  items: KitchenOrderItem[];
  kitchenNote?: string;
  roundLabel?: string;
}): Promise<PrintSaleReceiptResult> {
  const { shop, items } = options;
  if (!items || items.length === 0) {
    return {
      success: false,
      printerName: 'None',
      failureReason: 'No kitchen items in this order.',
    };
  }

  const printerSettings = getShopPrinterSettings(shop);
  const paperWidth = printerSettings.thermalPaperWidth || '80mm';
  const format: 'thermal-58mm' | 'thermal-80mm' =
    paperWidth === '58mm' ? 'thermal-58mm' : 'thermal-80mm';

  // Resolve target printer: dedicated kitchen printer (Option B) OR counter receipt printer (Option A)
  let targetPrinterName = '';
  if (
    shop.kitchenPrinterRouting === 'dedicated_printer' &&
    printerSettings.kitchenPrinterId?.trim()
  ) {
    targetPrinterName = printerSettings.kitchenPrinterId.trim();
  } else {
    const resolved = resolveEffectivePrinter(shop, 'thermal');
    targetPrinterName = resolved.isAssigned
      ? resolved.printerName
      : printerSettings.receiptPrinterId || '';
  }

  const html = generateKitchenOrderTicketHtml({
    ...options,
    paperWidth,
  });

  const desktopApi =
    typeof window !== 'undefined' ? window.smartmindDesktopApi : undefined;

  if (desktopApi?.printDocument) {
    try {
      const result = await desktopApi.printDocument({
        printerName: targetPrinterName,
        format,
        html,
        copies: 1,
      });
      return {
        success: result.success,
        printerName: targetPrinterName || 'Default Printer',
        failureReason: result.failureReason,
      };
    } catch (error) {
      return {
        success: false,
        printerName: targetPrinterName || 'Default Printer',
        failureReason:
          error instanceof Error ? error.message : 'Kitchen print failed.',
      };
    }
  }

  // Browser fallback via hidden iframe (never blocked by popup blockers)
  if (typeof document !== 'undefined') {
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.visibility = 'hidden';
    document.body.appendChild(iframe);

    const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
    if (iframeDoc && iframe.contentWindow) {
      iframeDoc.open();
      iframeDoc.write(html);
      iframeDoc.close();
      const cleanup = () => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      };
      setTimeout(() => {
        try {
          const win = iframe.contentWindow;
          if (!win) {
            cleanup();
            return;
          }
          win.onafterprint = cleanup;
          win.focus();
          win.print();
          setTimeout(cleanup, 60_000);
        } catch {
          cleanup();
        }
      }, 150);
      return {
        success: true,
        printerName: targetPrinterName || 'System Print Dialog',
      };
    }
  }

  return {
    success: false,
    printerName: targetPrinterName || 'None',
    failureReason: 'No printer interface available.',
  };
}

/**
 * Generates a crisp Thermal (58mm/80mm) or A4 End of Day (Z-Report) HTML slip
 * for Managers, Accounts, and Business Owners to reconcile against physical cash & POS slips.
 */
export function generateEndOfDayZReportHtml(options: {
  report: EndOfDayReportData;
  shop: Shop;
  business: Business;
  generatedByName: string;
  paperWidth?: '80mm' | '58mm' | 'A4';
}): string {
  const { report, shop, business, generatedByName, paperWidth = '80mm' } = options;
  const symbol = business.currencySymbol || '₦';
  const isA4 = paperWidth === 'A4';
  const widthCss = isA4 ? '190mm' : paperWidth === '58mm' ? '48mm' : '72mm';
  const fontSizeCss = isA4 ? '12.5px' : paperWidth === '58mm' ? '11.5px' : '12.5px';
  const printedAt = new Date().toLocaleString('en-NG', {
    dateStyle: 'medium',
    timeStyle: 'short',
  });

  const staffBreakdownHtml =
    report.staffFilterUserId === 'all' && report.staffRows.length > 0
      ? `
        <div class="divider"></div>
        <div class="section-title">STAFF BREAKDOWN</div>
        ${report.staffRows
          .map(
            (row) => `
          <div class="staff-block">
            <div class="row heavy"><span>${escapeHtml(row.staffName)}</span><span>${escapeHtml(formatCurrency(row.netSales, symbol))}</span></div>
            <div class="sub-row"><span>Rcpts: ${row.receiptCount} | Cash: ${escapeHtml(formatCurrency(row.expectedCash, symbol))}</span></div>
            <div class="sub-row"><span>POS: ${escapeHtml(formatCurrency(row.posCardSales + row.debtPosDeposits, symbol))} | Trf: ${escapeHtml(formatCurrency(row.bankTransferSales + row.debtTransferDeposits, symbol))}</span></div>
            ${
              row.transfersOutUnits > 0 || row.transfersInUnits > 0
                ? `<div class="sub-row"><span>Stock Out: -${row.transfersOutUnits} | In: +${row.transfersInUnits}</span></div>`
                : ''
            }
          </div>
        `
          )
          .join('')}
      `
      : '';

  return `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>End of Day Z-Report — ${escapeHtml(shop.name)} (${escapeHtml(report.dateYmd)})</title>
  <style>
    @page { margin: ${isA4 ? '14mm' : '2mm'}; }
    * { box-sizing: border-box; }
    body {
      font-family: Arial, 'Segoe UI', Tahoma, sans-serif;
      width: ${widthCss};
      margin: 0 auto;
      padding: ${isA4 ? '8px 0' : '4px 0'};
      color: #000000;
      background: #ffffff;
      font-size: ${fontSizeCss};
      font-weight: 700;
      line-height: 1.4;
      -webkit-print-color-adjust: exact;
    }
    .center { text-align: center; }
    .bold { font-weight: 800; }
    .heavy { font-weight: 900; }
    .title { font-size: ${isA4 ? '18px' : '15px'}; font-weight: 900; letter-spacing: 0.4px; }
    .banner {
      border-top: 2px solid #000000;
      border-bottom: 2px solid #000000;
      padding: 5px 0;
      margin: 6px 0;
      font-weight: 900;
      font-size: ${isA4 ? '14px' : '13px'};
      text-align: center;
    }
    .divider { border-top: 1.5px dashed #000000; margin: 7px 0; }
    .section-title { font-weight: 900; margin-bottom: 4px; text-transform: uppercase; font-size: ${isA4 ? '13px' : '12px'}; }
    .row { display: flex; justify-content: space-between; gap: 6px; margin: 2.5px 0; font-weight: 700; }
    .sub-row { font-size: ${isA4 ? '11.5px' : '11px'}; color: #000000; font-weight: 700; margin: 1.5px 0; }
    .staff-block { padding: 4px 0; border-bottom: 1px dotted #000000; }
    .total-box {
      border: 2px solid #000000;
      padding: 7px;
      margin: 7px 0;
    }
    .sig-row { margin-top: 20px; border-top: 1.5px solid #000000; padding-top: 4px; font-size: 11px; font-weight: 700; }
  </style>
</head>
<body>
  <div class="center">
    <div class="title">${escapeHtml(business.name)}</div>
    <div class="bold">${escapeHtml(shop.name)} (${escapeHtml(shop.code)})</div>
    ${shop.address ? `<div>${escapeHtml(shop.address)}</div>` : ''}
  </div>

  <div class="banner">*** END OF DAY (Z-REPORT) ***</div>

  <div class="row"><span>Business Date:</span><span class="bold">${escapeHtml(report.dateYmd)}</span></div>
  <div class="row"><span>Scope / Staff:</span><span class="bold">${escapeHtml(report.staffFilterLabel)}</span></div>
  <div class="row"><span>Printed By:</span><span>${escapeHtml(generatedByName)}</span></div>
  <div class="row"><span>Printed At:</span><span>${escapeHtml(printedAt)}</span></div>

  <div class="divider"></div>
  <div class="section-title">SALES SUMMARY</div>
  <div class="row"><span>Completed Receipts:</span><span class="bold">${report.totalReceipts}</span></div>
  <div class="row"><span>Total Units Sold:</span><span>${report.totalUnitsSold}</span></div>
  <div class="row"><span>Gross Sales:</span><span>${escapeHtml(formatCurrency(report.grossSales, symbol))}</span></div>
  ${report.totalDiscounts > 0 ? `<div class="row"><span>Discounts:</span><span>-${escapeHtml(formatCurrency(report.totalDiscounts, symbol))}</span></div>` : ''}
  ${report.totalTax > 0 ? `<div class="row"><span>VAT / Tax:</span><span>${escapeHtml(formatCurrency(report.totalTax, symbol))}</span></div>` : ''}
  ${report.totalVipSurcharge > 0 ? `<div class="row"><span>VIP Surcharge:</span><span>${escapeHtml(formatCurrency(report.totalVipSurcharge, symbol))}</span></div>` : ''}
  ${report.totalRefunds > 0 ? `<div class="row"><span>Returns (${report.returnedReceiptsCount}):</span><span>-${escapeHtml(formatCurrency(report.totalRefunds, symbol))}</span></div>` : ''}
  ${report.invoiceCountIssued > 0 ? `<div class="row"><span>Commercial Invoices (${report.invoiceCountIssued}):</span><span>${escapeHtml(formatCurrency(report.invoiceTotalIssued, symbol))}</span></div>` : ''}
  <div class="row bold"><span>NET SALES:</span><span>${escapeHtml(formatCurrency(report.netSales, symbol))}</span></div>

  <div class="divider"></div>
  <div class="section-title">PAYMENT &amp; TENDER TOTALS</div>
  <div class="row"><span>Cash Sales:</span><span>${escapeHtml(formatCurrency(report.cashSales, symbol))}</span></div>
  <div class="row"><span>POS / Card Sales:</span><span>${escapeHtml(formatCurrency(report.posCardSales, symbol))}</span></div>
  <div class="row"><span>Bank Transfer Sales:</span><span>${escapeHtml(formatCurrency(report.bankTransferSales, symbol))}</span></div>
  <div class="row"><span>Credit Sales (Debt):</span><span>${escapeHtml(formatCurrency(report.creditSales, symbol))}</span></div>
  ${
    report.invoicePaymentsTotal > 0
      ? `
    <div class="divider"></div>
    <div class="section-title">INVOICE PAYMENTS COLLECTED</div>
    ${report.invoiceCashPayments > 0 ? `<div class="row"><span>Cash Payments:</span><span>${escapeHtml(formatCurrency(report.invoiceCashPayments, symbol))}</span></div>` : ''}
    ${report.invoicePosPayments > 0 ? `<div class="row"><span>POS / Card Payments:</span><span>${escapeHtml(formatCurrency(report.invoicePosPayments, symbol))}</span></div>` : ''}
    ${report.invoiceTransferPayments > 0 ? `<div class="row"><span>Transfer Payments:</span><span>${escapeHtml(formatCurrency(report.invoiceTransferPayments, symbol))}</span></div>` : ''}
    <div class="row bold"><span>Total Invoice Payments:</span><span>${escapeHtml(formatCurrency(report.invoicePaymentsTotal, symbol))}</span></div>
  `
      : ''
  }
  ${
    report.debtDepositsTotal > 0
      ? `
    <div class="divider"></div>
    <div class="section-title">DEBT BOOK DEPOSITS COLLECTED</div>
    ${report.debtCashDeposits > 0 ? `<div class="row"><span>Cash Deposits:</span><span>${escapeHtml(formatCurrency(report.debtCashDeposits, symbol))}</span></div>` : ''}
    ${report.debtPosDeposits > 0 ? `<div class="row"><span>POS / Card Deposits:</span><span>${escapeHtml(formatCurrency(report.debtPosDeposits, symbol))}</span></div>` : ''}
    ${report.debtTransferDeposits > 0 ? `<div class="row"><span>Transfer Deposits:</span><span>${escapeHtml(formatCurrency(report.debtTransferDeposits, symbol))}</span></div>` : ''}
    <div class="row bold"><span>Total Debt Deposits:</span><span>${escapeHtml(formatCurrency(report.debtDepositsTotal, symbol))}</span></div>
  `
      : ''
  }

  <div class="total-box">
    <div class="section-title center">EXPECTED TO RECONCILE</div>
    <div class="row bold"><span>EXPECTED CASH:</span><span>${escapeHtml(formatCurrency(report.totalExpectedCash, symbol))}</span></div>
    <div class="row bold"><span>EXPECTED POS/CARD:</span><span>${escapeHtml(formatCurrency(report.totalExpectedPosCard, symbol))}</span></div>
    <div class="row bold"><span>EXPECTED TRANSFER:</span><span>${escapeHtml(formatCurrency(report.totalExpectedBankTransfer, symbol))}</span></div>
    <div class="divider"></div>
    <div class="row bold"><span>TOTAL COLLECTED:</span><span>${escapeHtml(formatCurrency(report.totalExpectedCollected, symbol))}</span></div>
  </div>

  <div class="section-title">STOCK TRANSFERS (NON-SALES)</div>
  <div class="row"><span>Transferred Out:</span><span class="bold">-${report.transferReconciliation.outgoingUnits} units (${report.transferReconciliation.outgoingCount})</span></div>
  <div class="row"><span>Transferred In:</span><span class="bold">+${report.transferReconciliation.incomingUnits} units (${report.transferReconciliation.incomingCount})</span></div>

  ${staffBreakdownHtml}

  <div class="sig-row">Manager / Accounts Signature &amp; Date</div>
  <div class="center sub-row" style="margin-top:8px;">Powered by SmartMind POS</div>
</body>
</html>`;
}

/**
 * Prints the End of Day (Z-Report) to the shop's configured printer (Thermal or A4)
 * via Electron silent printing or hidden-iframe fallback in web browsers.
 */
export async function printEndOfDayZReport(options: {
  report: EndOfDayReportData;
  shop: Shop;
  business: Business;
  generatedByName: string;
}): Promise<PrintSaleReceiptResult> {
  const { shop } = options;
  const resolved = resolveEffectivePrinter(shop);
  const paperWidth: '80mm' | '58mm' | 'A4' =
    resolved.format === 'A4'
      ? 'A4'
      : resolved.format === 'thermal-58mm'
      ? '58mm'
      : '80mm';

  const html = generateEndOfDayZReportHtml({
    ...options,
    paperWidth,
  });

  const desktopApi =
    typeof window !== 'undefined' ? window.smartmindDesktopApi : undefined;

  if (desktopApi?.printDocument) {
    try {
      const result = await desktopApi.printDocument({
        printerName: resolved.isAssigned ? resolved.printerName : '',
        format: resolved.format,
        html,
        copies: 1,
      });
      return {
        success: result.success,
        printerName: resolved.isAssigned ? resolved.printerName : 'Default Printer',
        failureReason: result.failureReason,
      };
    } catch (error) {
      return {
        success: false,
        printerName: resolved.printerName || 'Default Printer',
        failureReason:
          error instanceof Error ? error.message : 'End of Day print failed.',
      };
    }
  }

  if (typeof document !== 'undefined') {
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.visibility = 'hidden';
    document.body.appendChild(iframe);

    const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
    if (iframeDoc && iframe.contentWindow) {
      iframeDoc.open();
      iframeDoc.write(html);
      iframeDoc.close();
      const cleanup = () => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      };
      setTimeout(() => {
        try {
          const win = iframe.contentWindow;
          if (!win) {
            cleanup();
            return;
          }
          win.onafterprint = cleanup;
          win.focus();
          win.print();
          setTimeout(cleanup, 60_000);
        } catch {
          cleanup();
        }
      }, 150);
      return {
        success: true,
        printerName: 'System Print Dialog',
      };
    }
  }

  return {
    success: false,
    printerName: 'None',
    failureReason: 'No printer interface available.',
  };
}
