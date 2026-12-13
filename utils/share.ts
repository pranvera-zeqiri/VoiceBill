import type { Invoice, InvoiceLanguage, User } from '@/types';
import { calcTotals, formatMoney } from '@/utils/format';
import { Share } from 'react-native';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';

export interface InvoiceSellerDetails {
  fullName: string;
  businessName: string;
  profession: string;
  phone: string;
  businessEmail: string;
  address: string;
  city: string;
  taxId: string;
  bankName: string;
  iban: string;
  invoiceLanguage: InvoiceLanguage;
}

export function invoiceSellerFromUser(user: User | null | undefined): InvoiceSellerDetails {
  return {
    fullName: user?.fullName ?? '',
    businessName: user?.businessName || 'VoiceBill',
    profession: user?.profession ?? '',
    phone: user?.phone ?? '',
    businessEmail: user?.businessEmail ?? '',
    address: user?.address ?? '',
    city: user?.city ?? '',
    taxId: user?.taxId ?? '',
    bankName: user?.bankName ?? '',
    iban: user?.iban ?? '',
    invoiceLanguage: user?.invoiceLanguage ?? 'sq',
  };
}

function escapeHtml(value: unknown) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;');
}

export async function generateAndShareInvoicePdf(
  invoice: Invoice,
  customerName: string,
  seller: InvoiceSellerDetails
) {
  const english = seller.invoiceLanguage === 'en';
  const totals = calcTotals(invoice.items, invoice.vatRate);
  const dateLocale = english ? 'en-GB' : 'sq-AL';
  const invoiceDate = new Intl.DateTimeFormat(dateLocale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(invoice.createdAt ?? `${invoice.date}T12:00:00`));
  const invoiceTime = invoice.createdAt
    ? new Intl.DateTimeFormat(dateLocale, { hour: '2-digit', minute: '2-digit' }).format(
        new Date(invoice.createdAt)
      )
    : '--:--';
  const workHours = invoice.items
    .filter((item) => item.unit.toLocaleLowerCase('sq-AL').includes('orë'))
    .reduce((sum, item) => sum + item.quantity, 0);
  const rows = invoice.items.map((item) => {
    const subtotal = item.quantity * item.unitPrice;
    return `
      <tr>
        <td>${escapeHtml(item.title)}</td>
        <td>${escapeHtml(item.quantity)} ${escapeHtml(item.unit)}</td>
        <td>${escapeHtml(formatMoney(item.unitPrice, invoice.currency))}</td>
        <td>${escapeHtml(formatMoney(subtotal, invoice.currency))}</td>
      </tr>`;
  }).join('');
  const labels = english
    ? {
        invoice: 'Invoice',
        paid: 'Paid',
        unpaid: 'Unpaid',
        customer: 'Customer',
        date: 'Date',
        time: 'Time',
        description: 'Work description',
        item: 'Item',
        quantity: 'Quantity',
        unitPrice: 'Unit price',
        subtotal: 'Subtotal',
        vat: 'VAT',
        bank: 'Bank transfer',
        total: 'Total',
      }
    : {
        invoice: 'Faturë',
        paid: 'E paguar',
        unpaid: 'E papaguar',
        customer: 'Klienti',
        date: 'Data',
        time: 'Ora',
        description: 'Përshkrimi i punës',
        item: 'Artikulli',
        quantity: 'Sasia',
        unitPrice: 'Çmimi për njësi',
        subtotal: 'Nëntotali',
        vat: 'TVSH',
        bank: 'Pagesa bankare',
        total: 'Gjithsej',
      };
  const paymentDetailsHtml = seller.iban
    ? `<div class="box">
        <h2>${labels.bank}</h2>
        ${seller.bankName ? `<div><strong>${english ? 'Bank' : 'Banka'}:</strong> ${escapeHtml(seller.bankName)}</div>` : ''}
        <div style="margin-top:8px"><strong>IBAN:</strong> ${escapeHtml(seller.iban)}</div>
      </div>`
    : '';
  const sellerLines = [
    seller.fullName,
    seller.profession,
    seller.phone,
    seller.businessEmail,
    [seller.address, seller.city].filter(Boolean).join(', '),
    seller.taxId ? `${english ? 'Tax ID' : 'NUI'}: ${seller.taxId}` : '',
  ]
    .filter(Boolean)
    .map((line) => `<div class="muted" style="margin-top:4px">${escapeHtml(line)}</div>`)
    .join('');
  const html = `
    <html>
      <head>
        <meta charset="utf-8" />
        <style>
          body { font-family: Arial, sans-serif; color: #1c1917; padding: 28px; }
          .top { display:flex; justify-content:space-between; align-items:flex-start; }
          h1 { margin:0 0 8px; font-size:28px; }
          .muted { color:#78716c; }
          .status { display:inline-block; margin-top:10px; padding:8px 12px; border-radius:14px;
            background:${invoice.status === 'paid' ? '#dcfce7' : '#ffedd5'};
            color:${invoice.status === 'paid' ? '#047857' : '#9a3412'}; font-weight:bold; }
          .box { background:#faf5ee; border-radius:12px; padding:16px; margin:20px 0; }
          table { width:100%; border-collapse:collapse; margin-top:10px; }
          th { background:#1c1917; color:white; text-align:left; padding:10px; }
          td { border-bottom:1px solid #e7e5e4; padding:10px; }
          td:last-child, th:last-child { text-align:right; }
          .total { margin-left:auto; width:260px; }
          .row { display:flex; justify-content:space-between; padding:6px 0; }
          .grand { border-top:2px solid #1c1917; margin-top:8px; padding-top:12px; font-size:18px;
            font-weight:bold; }
        </style>
      </head>
      <body>
        <div class="top">
          <div>
            <h1>${labels.invoice} #${escapeHtml(invoice.number)}</h1>
            <div><strong>${escapeHtml(seller.businessName)}</strong></div>
            ${sellerLines}
          </div>
          <div class="status">${invoice.status === 'paid' ? labels.paid : labels.unpaid}</div>
        </div>
        <div class="box">
          <div><strong>${labels.customer}:</strong> ${escapeHtml(customerName)}</div>
          <div style="margin-top:8px"><strong>${labels.date}:</strong> ${escapeHtml(invoiceDate)}</div>
          <div style="margin-top:8px"><strong>${labels.time}:</strong> ${escapeHtml(invoiceTime)}</div>
        </div>
        <h2>${labels.description}</h2>
        <p>${escapeHtml(invoice.title)}</p>
        ${workHours > 0 ? `<p class="muted">${english ? 'Work hours' : 'Orët e punës'}: ${escapeHtml(workHours)} ${english ? 'hours' : 'orë'}</p>` : ''}
        <table>
          <thead><tr><th>${labels.item}</th><th>${labels.quantity}</th><th>${labels.unitPrice}</th><th>${labels.subtotal}</th></tr></thead>
          <tbody>${rows}</tbody>
        </table>
        <div class="total">
          <div class="row"><span>${labels.subtotal}</span><strong>${escapeHtml(formatMoney(totals.subtotal, invoice.currency))}</strong></div>
          ${totals.vat > 0 ? `<div class="row"><span>${labels.vat} ${escapeHtml(invoice.vatRate)}%</span><strong>${escapeHtml(formatMoney(totals.vat, invoice.currency))}</strong></div>` : ''}
          <div class="row grand"><span>${labels.total} (${escapeHtml(invoice.currency)})</span><span>${escapeHtml(formatMoney(totals.total, invoice.currency))}</span></div>
        </div>
        ${paymentDetailsHtml}
      </body>
    </html>`;

  const file = await Print.printToFileAsync({ html, base64: false });
  await Sharing.shareAsync(file.uri, {
    UTI: '.pdf',
    mimeType: 'application/pdf',
    dialogTitle: `Fatura #${invoice.number}`,
  });
  return file.uri;
}

/** Opens the native share sheet (WhatsApp, Email, SMS...). Returns true if shared. */
export async function shareInvoice(
  invoice: Invoice,
  customerName: string,
  seller: InvoiceSellerDetails
): Promise<boolean> {
  const t = calcTotals(invoice.items, invoice.vatRate);
  const english = seller.invoiceLanguage === 'en';
  const labels = english
    ? { invoice: 'Invoice', customer: 'For', date: 'Date', time: 'Time', bank: 'Bank', subtotal: 'Subtotal', vat: 'VAT', total: 'Total' }
    : { invoice: 'Fatura', customer: 'Për', date: 'Data', time: 'Ora', bank: 'Banka', subtotal: 'Nëntotali', vat: 'TVA', total: 'Totali' };
  const dateLocale = english ? 'en-GB' : 'sq-AL';
  const invoiceDate = new Intl.DateTimeFormat(dateLocale, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(invoice.createdAt ?? `${invoice.date}T12:00:00`));
  const invoiceTime = invoice.createdAt
    ? new Intl.DateTimeFormat(dateLocale, { hour: '2-digit', minute: '2-digit' }).format(
        new Date(invoice.createdAt)
      )
    : '--:--';
  const lines = invoice.items.map(
    (i) =>
      `• ${i.title} (${i.quantity} ${i.unit} × ${formatMoney(i.unitPrice, invoice.currency)}) — ${formatMoney(
        i.quantity * i.unitPrice,
        invoice.currency
      )}`
  );
  const message = [
    `${labels.invoice} #${invoice.number} — ${seller.businessName}`,
    seller.fullName,
    seller.profession,
    seller.phone,
    seller.businessEmail,
    [seller.address, seller.city].filter(Boolean).join(', '),
    seller.taxId ? `${english ? 'Tax ID' : 'NUI'}: ${seller.taxId}` : '',
    `${labels.customer}: ${customerName}`,
    `${labels.date}: ${invoiceDate}`,
    `${labels.time}: ${invoiceTime}`,
    ...(seller.iban
      ? [
          ...(seller.bankName ? [`${labels.bank}: ${seller.bankName}`] : []),
          `IBAN: ${seller.iban}`,
        ]
      : []),
    '',
    ...lines,
    '',
    `${labels.subtotal}: ${formatMoney(t.subtotal, invoice.currency)}`,
    ...(invoice.vatRate > 0 ? [`${labels.vat} ${invoice.vatRate}%: ${formatMoney(t.vat, invoice.currency)}`] : []),
    `${labels.total}: ${formatMoney(t.total, invoice.currency)}`,
  ].join('\n');

  const result = await Share.share({ message, title: `Fatura #${invoice.number}` });
  return result.action === Share.sharedAction;
}

export async function shareReminder(
  invoice: Invoice,
  customerName: string
): Promise<boolean> {
  const total = calcTotals(invoice.items, invoice.vatRate).total;
  const message = `Përshëndetje ${customerName}, ju kujtojmë se fatura #${invoice.number} prej ${formatMoney(
    total,
    invoice.currency
  )} është ende e papaguar. Faleminderit!`;
  const result = await Share.share({ message });
  return result.action === Share.sharedAction;
}