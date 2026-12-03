import { code128Runs } from './code128';
import type { Product } from '../types';

/**
 * Where everything goes on a strip tag, in printer dots (203 dpi: 8 dots per millimetre).
 * The TSC file, the on-screen preview and the browser print all draw from this one layout,
 * so what the preview shows is what comes out of the printer.
 */
export const DOTS_PER_MM = 8;
export const mm = (v: number) => Math.round(v * DOTS_PER_MM);

/** Width in dots of one character of the printer's built-in fonts "2" and "3". */
export const CHAR_WIDTH = { '2': 12, '3': 16 } as const;
export const CHAR_HEIGHT = { '2': 20, '3': 24 } as const;
/** The printer prints a code's own text under the barcode in a font about this wide per character. */
const CODE_TEXT_WIDTH = 16;

// TSPL text must be plain ASCII and cannot hold a double quote.
export const clean = (s: string, max: number) => s.normalize('NFKD').replace(/[^\x20-\x7e]/g, '').replace(/"/g, "'").trim().slice(0, max);

/** Number of Code 128 modules (bars/spaces units) for a code printed as subset B. */
export const modules = (code: string) => (code.length + 2) * 11 + 13;

export interface TagText { x: number; y: number; font: '2' | '3'; text: string }
export interface StripLabel { brand: string; model: string; detail: string; mrp: number; code: string }
export interface StripOptions { width: number; height: number; leftMargin: number }
export interface StripLayout {
  width: number;
  height: number;
  texts: TagText[];
  barcode: { x: number; y: number; height: number; narrow: number; code: string };
  /** Where the printer puts the code's own text, under the barcode. */
  codeText: { x: number; y: number };
}

/**
 * Row 1: brand, model and MRP. Row 2: the barcode, as wide as the tag allows (3-dot bars scan far more easily than 2-dot).
 * Row 3: the code's own text on the left and the colour / size on the right, kept apart so they never read as one code.
 * 5 mm stay empty at the right edge, and the empty tail is the barcode's left clear zone.
 */
export function layoutStrip(l: StripLabel, o: StripOptions): StripLayout {
  const W = mm(o.width);
  const H = mm(o.height);
  const xLeft = mm(o.leftMargin);
  const xBar = xLeft >= mm(4) ? xLeft : xLeft + mm(3);
  const narrow = [3, 2].find((n) => modules(l.code) * n <= W - mm(5) - xBar) ?? 1;
  const top = Math.max(2, Math.round(H * 0.05));
  const texts: TagText[] = [];

  const mrpText = `MRP. ${Math.round(l.mrp)}`;
  const mrpX = W - mm(5) - mrpText.length * CHAR_WIDTH['3'];
  const room = mrpX - xLeft - mm(2);
  const gap = 12;
  const brand = clean(l.brand.toUpperCase(), 40);
  const model = clean(l.model, 40);
  const fits = (brandFont: '2' | '3', modelChars: number) => brand.length * CHAR_WIDTH[brandFont] + (modelChars ? gap + modelChars * CHAR_WIDTH['2'] : 0) <= room;
  // The whole brand and the whole model if they fit (brand larger first), then the whole brand with a shortened model.
  let brandFont: '2' | '3' = '3';
  let modelChars = model.length;
  if (!fits('3', model.length)) {
    if (fits('2', model.length)) brandFont = '2';
    else {
      const left = (font: '2' | '3') => Math.floor((room - brand.length * CHAR_WIDTH[font] - gap) / CHAR_WIDTH['2']);
      if (left('3') >= 4) modelChars = Math.min(model.length, left('3'));
      else if (left('2') >= 4) { brandFont = '2'; modelChars = Math.min(model.length, left('2')); }
      else { brandFont = '2'; modelChars = 0; }
    }
  }
  const brandText = brand.slice(0, Math.max(1, Math.floor(room / CHAR_WIDTH[brandFont])));
  texts.push({ x: xLeft, y: brandFont === '3' ? top : top + 4, font: brandFont, text: brandText });
  if (modelChars > 0 && brandText === brand) texts.push({ x: xLeft + brand.length * CHAR_WIDTH[brandFont] + gap, y: top + 4, font: '2', text: clean(model, modelChars) });
  texts.push({ x: mrpX, y: top, font: '3', text: mrpText });

  const barY = top + 32;
  const barH = Math.max(24, H - barY - 34);
  const barEnd = xBar + modules(l.code) * narrow;
  const rowY = barY + barH + 4;
  const detailMin = xBar + l.code.length * CODE_TEXT_WIDTH + mm(3);
  const detailChars = Math.floor((barEnd - detailMin) / CHAR_WIDTH['3']);
  const detail = clean(l.detail.replace(/\s+/g, ' '), Math.max(0, detailChars));
  if (detail) texts.push({ x: barEnd - detail.length * CHAR_WIDTH['3'], y: rowY, font: '3', text: detail });

  return { width: W, height: H, texts, barcode: { x: xBar, y: barY, height: barH, narrow, code: clean(l.code, 40) }, codeText: { x: xBar, y: rowY } };
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The tag drawn as SVG shapes (in dots), for the preview and for printing through the browser. */
export function stripSvgInner(layout: StripLayout): string {
  let out = '';
  for (const t of layout.texts) {
    const w = CHAR_WIDTH[t.font], h = CHAR_HEIGHT[t.font];
    out += `<text x="${t.x}" y="${(t.y + h * 0.82).toFixed(1)}" font-family="Courier New,monospace" font-size="${(h * 0.95).toFixed(1)}"${t.font === '3' ? ' font-weight="bold"' : ''} textLength="${t.text.length * w}" lengthAdjust="spacingAndGlyphs" fill="#111">${esc(t.text)}</text>`;
  }
  const b = layout.barcode;
  let x = b.x, bar = true, rects = '';
  for (const run of code128Runs(b.code)) { if (bar) rects += `<rect x="${x}" y="${b.y}" width="${run * b.narrow}" height="${b.height}"/>`; x += run * b.narrow; bar = !bar; }
  out += `<g fill="#111">${rects}</g>`;
  out += `<text x="${layout.codeText.x}" y="${(layout.codeText.y + 20 * 0.82).toFixed(1)}" font-family="Courier New,monospace" font-size="19" textLength="${b.code.length * CODE_TEXT_WIDTH}" lengthAdjust="spacingAndGlyphs" fill="#111">${esc(b.code)}</text>`;
  return out;
}

/** What is printed at the bottom right: colour and size (or a contact lens's power, base curve and expiry), told apart by " - ". */
export function tagDetail(p: Pick<Product, 'category' | 'color' | 'size' | 'power' | 'baseCurve' | 'expiry'>): string {
  const parts = p.category === 'Contact Lens'
    ? [p.power && `PWR ${p.power}`, p.color, p.baseCurve && `BC ${p.baseCurve}`, p.expiry && `EXP ${p.expiry}`]
    : [p.color, p.size];
  return parts.map((x) => (x || '').toString().trim()).filter(Boolean).join(' - ');
}
