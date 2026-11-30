import { COMPOSITION_DECLARATION } from './billOfSupply';
import { Invoice, StoreProfile } from '../types';
import { A4, buildPdf, PdfPage } from './pdf';

/**
 * Renders an invoice to a shareable PNG entirely on a <canvas> — no external
 * libraries, works fully offline. Used to put the invoice on the clipboard so
 * the shopkeeper can paste it straight into a WhatsApp chat next to the text
 * template.
 */

const WIDTH = 820;
const PAD = 48;
const INK = '#0f172a';
const MUTED = '#64748b';
const ACCENT = '#7c3aed';
const LINE = '#e2e8f0';

const rupee = (n: number) => '₹' + (Number(n) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 });

type Ctx = CanvasRenderingContext2D;

function draw(
  ctx: Ctx,
  inv: Invoice,
  store: StoreProfile,
  measure: boolean,
  qrImg: HTMLImageElement | null,
  sigImg: HTMLImageElement | null = null
): number {
  let y = PAD;
  const x = PAD;
  const right = WIDTH - PAD;
  const contentW = WIDTH - PAD * 2;

  const text = (
    s: string,
    px: number,
    py: number,
    font: string,
    color: string,
    align: CanvasTextAlign = 'left'
  ) => {
    if (!measure) {
      ctx.font = font;
      ctx.fillStyle = color;
      ctx.textAlign = align;
      ctx.fillText(s, px, py);
    }
  };

  const rule = (py: number, color = LINE) => {
    if (!measure) {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x, py);
      ctx.lineTo(right, py);
      ctx.stroke();
    }
  };

  text(COMPOSITION_DECLARATION, x, y, '600 11px system-ui, sans-serif', INK);
  y += 24;

  // ---- Header
  text((store.name || 'JIYA OPTICALS').toUpperCase(), x, y + 30, '800 32px system-ui, sans-serif', INK);
  y += 44;
  if (store.tagline) {
    text(store.tagline, x, y, '400 14px system-ui, sans-serif', MUTED);
    y += 20;
  }
  const addr = [store.addressLine1, store.addressLine2, store.city && `${store.city} - ${store.pincode || ''}`]
    .filter(Boolean)
    .join(', ');
  if (addr) {
    text(addr, x, y, '400 13px system-ui, sans-serif', MUTED);
    y += 18;
  }
  text(
    `Ph: ${store.phone || '-'}${store.email ? '   |   ' + store.email : ''}`,
    x,
    y,
    '500 13px system-ui, sans-serif',
    MUTED
  );
  y += 18;
  if (store.gstin) {
    text(`GSTIN: ${store.gstin}${store.panNo ? '    PAN: ' + store.panNo : ''}`, x, y, '700 12px system-ui, sans-serif', INK);
    y += 18;
  }

  y += 10;
  rule(y);
  y += 26;

  // ---- Invoice meta band
  if (!measure) {
    ctx.fillStyle = ACCENT;
    ctx.fillRect(x, y - 18, 150, 26);
    ctx.fillStyle = '#fff';
    ctx.font = '800 13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('BILL OF SUPPLY', x + 12, y);
  }
  text(`#${inv.invoiceNo}`, x + 168, y, '800 15px system-ui, sans-serif', INK);
  text(`${inv.date}  ${inv.time || ''}`, right, y, '500 13px system-ui, sans-serif', MUTED, 'right');
  y += 30;

  // ---- Customer box
  text('BILLED TO', x, y, '700 11px system-ui, sans-serif', MUTED);
  text('ORDER', right, y, '700 11px system-ui, sans-serif', MUTED, 'right');
  y += 18;
  text(inv.customerName || '-', x, y, '700 15px system-ui, sans-serif', INK);
  text(inv.orderStatus || '-', right, y, '700 14px system-ui, sans-serif', ACCENT, 'right');
  y += 18;
  text(`+91 ${inv.customerMobile || ''}`, x, y, '400 13px system-ui, sans-serif', MUTED);
  if (inv.deliveryDate) text(`Delivery: ${inv.deliveryDate}`, right, y, '400 13px system-ui, sans-serif', MUTED, 'right');
  y += 22;

  // ---- Prescription
  if (inv.prescription) {
    const p = inv.prescription;
    rule(y);
    y += 20;
    text(`EYE POWER   (PD: ${p.pdMm || '-'} mm)`, x, y, '700 11px system-ui, sans-serif', MUTED);
    y += 18;
    const eye = (lbl: string, e: { sph: string; cyl: string; axis: string; add: string }) => {
      text(
        `${lbl}   SPH ${e.sph || '0.00'}   CYL ${e.cyl || '0.00'}   AXIS ${e.axis || '-'}   ADD ${e.add || '-'}`,
        x,
        y,
        '500 13px ui-monospace, monospace',
        INK
      );
      y += 18;
    };
    eye('R (OD)', p.rightEye);
    eye('L (OS)', p.leftEye);
    if (p.notes) {
      text(`Lens / Coating: ${p.notes}`, x, y, '400 12px system-ui, sans-serif', MUTED);
      y += 18;
    }
    y += 4;
  }

  // ---- Items table
  rule(y);
  y += 20;
  const cQty = right - 320;
  const cRate = right - 180;
  const cAmt = right;
  text('#', x, y, '700 11px system-ui, sans-serif', MUTED);
  text('ITEM', x + 24, y, '700 11px system-ui, sans-serif', MUTED);
  text('QTY', cQty, y, '700 11px system-ui, sans-serif', MUTED, 'right');
  text('RATE', cRate, y, '700 11px system-ui, sans-serif', MUTED, 'right');
  text('AMOUNT', cAmt, y, '700 11px system-ui, sans-serif', MUTED, 'right');
  y += 10;
  rule(y);
  y += 20;

  let serial = 0;
  for (const it of inv.items) {
    serial += 1;
    let nm = it.name || '';
    if (!measure) {
      ctx.font = '500 13px system-ui, sans-serif';
      while (ctx.measureText(nm).width > cQty - x - 40 && nm.length > 4) nm = nm.slice(0, -2);
      if (nm !== it.name) nm += '…';
    }
    text(`${serial}.`, x, y, '600 12px system-ui, sans-serif', MUTED);
    text(nm, x + 24, y, '500 13px system-ui, sans-serif', INK);
    text(String(it.qty), cQty, y, '500 13px system-ui, sans-serif', INK, 'right');
    text(rupee(it.unitPrice), cRate, y, '400 12px system-ui, sans-serif', MUTED, 'right');
    text(rupee(it.totalAmount), cAmt, y, '700 13px system-ui, sans-serif', INK, 'right');
    y += 20;
    if (it.frameModel) {
      text(`Model: ${it.frameModel}`, x + 10, y, '400 11px system-ui, sans-serif', MUTED);
      y += 16;
    }
    if (it.unitCodes?.length) {
      text(`Tag: ${it.unitCodes.join(', ')}`, x + 10, y, '400 11px system-ui, sans-serif', MUTED);
      y += 16;
    }
    if (it.lensDetails) {
      text(it.lensDetails, x + 10, y, '400 11px system-ui, sans-serif', MUTED);
      y += 16;
    }
  }
  const extraCharges = inv.charges?.length ? inv.charges : inv.fittingTotal > 0 ? [{ label: 'Fitting & Glazing Lab Charges', amount: inv.fittingTotal }] : [];
  for (const c of extraCharges) {
    text(c.label, x, y, '500 13px system-ui, sans-serif', INK);
    text(rupee(c.amount), cAmt, y, '700 13px system-ui, sans-serif', INK, 'right');
    y += 20;
  }

  y += 6;
  rule(y);
  y += 22;

  // ---- Totals (right aligned block)
  const tl = right - 300;
  const trow = (lbl: string, val: string, bold = false, color = INK) => {
    text(lbl, tl, y, `${bold ? 700 : 400} 13px system-ui, sans-serif`, bold ? INK : MUTED);
    text(val, right, y, `${bold ? 800 : 600} 13px system-ui, sans-serif`, color, 'right');
    y += 22;
  };
  trow('Subtotal', rupee(inv.subtotal));
  if (inv.totalDiscount > 0) trow('Discount', '- ' + rupee(inv.totalDiscount), false, ACCENT);
  if (Math.abs(inv.roundOff || 0) >= 0.01) trow('Round off', `${inv.roundOff < 0 ? '- ' : '+ '}${rupee(Math.abs(inv.roundOff))}`);
  y += 2;
  rule(y - 12, LINE);
  if (!measure) {
    ctx.fillStyle = '#f5f3ff';
    ctx.fillRect(tl - 12, y - 16, right - tl + 12, 30);
  }
  trow('GRAND TOTAL', rupee(inv.netPayable), true, ACCENT);
  y += 4;
  trow(`Paid (${inv.paymentMode || '-'})`, rupee(inv.advancePaid));
  if (inv.balanceDue > 0) trow('Balance Due', rupee(inv.balanceDue), true, '#e11d48');
  else trow('Status', 'FULLY PAID', true, '#059669');

  y += 12;
  rule(y);
  y += 24;
  text(
    `Thank you for choosing ${store.name || 'us'}!`,
    WIDTH / 2,
    y,
    '600 13px system-ui, sans-serif',
    INK,
    'center'
  );
  y += 18;
  const foot = [store.phone && `Call ${store.phone}`, store.upiId && `UPI ${store.upiId}`].filter(Boolean).join('   •   ');
  if (foot) {
    text(foot, WIDTH / 2, y, '400 12px system-ui, sans-serif', MUTED, 'center');
    y += 18;
  }

  // Signature block: always shown, with the uploaded signature when there is one and a blank space to sign otherwise.
  y += 10;
  text(`For ${store.name || 'us'}`, right, y, '500 11px system-ui, sans-serif', MUTED, 'right');
  y += 6;
  const sigH = 46;
  if (sigImg && !measure) {
    const w = Math.min(160, (sigImg.width / sigImg.height) * sigH);
    try {
      ctx.drawImage(sigImg, right - w, y, w, sigH);
    } catch {
      /* ignore a broken image */
    }
  }
  y += sigH + 4;
  if (!measure) {
    ctx.strokeStyle = LINE;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(right - 170, y - 2);
    ctx.lineTo(right, y - 2);
    ctx.stroke();
  }
  y += 10;
  text('Authorised Signatory', right, y, '600 11px system-ui, sans-serif', MUTED, 'right');
  y += 14;

  if (qrImg) {
    y += 10;
    const size = 132;
    const qx = (WIDTH - size) / 2;
    if (!measure) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(qx - 6, y - 6, size + 12, size + 12);
      ctx.strokeStyle = LINE;
      ctx.lineWidth = 1;
      ctx.strokeRect(qx - 6, y - 6, size + 12, size + 12);
      try {
        ctx.drawImage(qrImg, qx, y, size, size);
      } catch {
        /* ignore a broken image */
      }
    }
    y += size + 16;
    text(
      inv.balanceDue > 0 ? `Scan to pay ₹${(Number(inv.balanceDue) || 0).toLocaleString('en-IN')}` : 'Scan to pay via any UPI app',
      WIDTH / 2,
      y,
      '600 12px system-ui, sans-serif',
      INK,
      'center'
    );
    y += 16;
  }

  return y + PAD;
}

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

/** Draws the invoice on a canvas (`scale` times the 820 px design width). */
async function renderInvoiceCanvas(inv: Invoice, store: StoreProfile, opts: { upiQrDataUrl?: string }, scale: number): Promise<HTMLCanvasElement> {
  const qrImg = opts.upiQrDataUrl ? await loadImage(opts.upiQrDataUrl) : null;
  const sigImg = store.signatureDataUrl ? await loadImage(store.signatureDataUrl) : null;
  const probe = document.createElement('canvas').getContext('2d')!;
  const height = Math.ceil(draw(probe, inv, store, true, qrImg, sigImg));

  const canvas = document.createElement('canvas');
  canvas.width = WIDTH * scale;
  canvas.height = height * scale;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(scale, scale);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, WIDTH, height);
  ctx.textBaseline = 'alphabetic';
  // accent top strip
  ctx.fillStyle = ACCENT;
  ctx.fillRect(0, 0, WIDTH, 6);
  draw(ctx, inv, store, false, qrImg, sigImg);
  return canvas;
}

export async function invoiceToPngBlob(
  inv: Invoice,
  store: StoreProfile,
  opts: { upiQrDataUrl?: string } = {}
): Promise<Blob> {
  const canvas = await renderInvoiceCanvas(inv, store, opts, Math.min(2, (window.devicePixelRatio || 1) * 1.5));
  return await new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not render invoice image'))), 'image/png')
  );
}

/** The invoice as an A4 PDF (a long invoice continues on more pages). */
export async function invoiceToPdfBlob(
  inv: Invoice,
  store: StoreProfile,
  opts: { upiQrDataUrl?: string } = {}
): Promise<Blob> {
  const canvas = await renderInvoiceCanvas(inv, store, opts, 2);
  const margin = 24;
  const sliceHeight = Math.floor(canvas.width * ((A4.height - margin * 2) / (A4.width - margin * 2)));
  const pages: PdfPage[] = [];
  for (let top = 0; top < canvas.height; top += sliceHeight) {
    const height = Math.min(sliceHeight, canvas.height - top);
    const slice = document.createElement('canvas');
    slice.width = canvas.width;
    slice.height = height;
    const ctx = slice.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, slice.width, height);
    ctx.drawImage(canvas, 0, top, canvas.width, height, 0, 0, canvas.width, height);
    const jpeg = await new Promise<Blob>((resolve, reject) =>
      slice.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not render invoice PDF'))), 'image/jpeg', 0.92)
    );
    pages.push({ jpeg: new Uint8Array(await jpeg.arrayBuffer()), width: slice.width, height });
  }
  return new Blob([buildPdf(pages, { title: `Invoice ${inv.invoiceNo}`, margin })], { type: 'application/pdf' });
}

/** Copy blob to clipboard; returns true on success. */
export async function copyBlobToClipboard(blob: Blob | Promise<Blob>): Promise<boolean> {
  try {
    const anyWin = window as unknown as { ClipboardItem?: typeof ClipboardItem };
    if (!navigator.clipboard || !anyWin.ClipboardItem) return false;
    await navigator.clipboard.write([new anyWin.ClipboardItem({ 'image/png': blob })]);
    return true;
  } catch {
    return false;
  }
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}
