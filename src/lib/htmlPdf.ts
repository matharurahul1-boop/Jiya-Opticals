import { A4, buildPdf, PdfPage } from './pdf';

/**
 * Turns the invoice exactly as it is laid out on screen (the same A4 or 80 mm slip that Print uses) into a PDF.
 * The element is copied into an SVG, drawn on a canvas at about 300 dpi and placed on the pages as pictures,
 * so the PDF looks like the printed bill with no second copy of the layout to keep in step.
 */

const MM = 96 / 25.4;
const SLIP_WIDTH_PT = 226.77; // 80 mm
const MARGIN_A4_PT = 28.35; // 10 mm, like the print margin
const MARGIN_SLIP_PT = 8.5; // 3 mm

/** Every style the page has, plus the print-only rules for the bill itself, so the copy lays out like Print does. */
function collectCss(): string {
  const parts: string[] = [];
  const printRules: string[] = [];
  for (const sheet of Array.from(document.styleSheets)) {
    let rules: CSSRuleList;
    try { rules = sheet.cssRules; } catch { continue; }
    for (const rule of Array.from(rules)) {
      if (rule instanceof CSSMediaRule && /print/.test(rule.conditionText || rule.media.mediaText)) {
        for (const inner of Array.from(rule.cssRules)) if (inner instanceof CSSStyleRule && /^\.invoice-/.test(inner.selectorText)) printRules.push(inner.cssText);
      } else parts.push(rule.cssText);
    }
  }
  return parts.join('\n') + '\n' + printRules.join('\n');
}

const cdata = (css: string) => `<![CDATA[${css.replace(/]]>/g, ']]]]><![CDATA[>')}]]>`;

/** Draws a copy of `source` at the given CSS width (`scale` times larger on the canvas). */
export async function captureElement(source: HTMLElement, width: number, scale: number): Promise<HTMLCanvasElement> {
  const css = collectCss();
  const clone = source.cloneNode(true) as HTMLElement;
  clone.querySelectorAll('.no-print').forEach((node) => node.remove());
  clone.style.margin = '0';
  const body = getComputedStyle(document.body);
  const wrapper = document.createElement('div');
  wrapper.setAttribute('style', `width:${width}px;background:#fff;color:#0c0a09;font-family:${body.fontFamily};font-size:16px;line-height:1.5;`);
  wrapper.appendChild(clone);
  const markup = new XMLSerializer().serializeToString(wrapper);

  // Measure in an iframe of the same width, so the height and the screen-size rules match what is drawn.
  const frame = document.createElement('iframe');
  frame.style.cssText = `position:fixed;left:-10000px;top:0;width:${width}px;height:10px;border:0;visibility:hidden;`;
  frame.srcdoc = `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body style="margin:0">${markup}</body></html>`;
  document.body.appendChild(frame);
  let height = 0;
  try {
    await new Promise<void>((resolve, reject) => { frame.onload = () => resolve(); frame.onerror = () => reject(new Error('measure failed')); });
    height = Math.ceil(frame.contentDocument?.body.scrollHeight || 0);
  } finally { frame.remove(); }
  if (height < 50) throw new Error('The bill could not be measured.');

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><foreignObject x="0" y="0" width="${width}" height="${height}"><style xmlns="http://www.w3.org/1999/xhtml">${cdata(css)}</style>${markup}</foreignObject></svg>`;
  const img = new Image();
  img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(width * scale);
  canvas.height = Math.round(height * scale);
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas;
}

/** A row of the canvas that is all white: a safe place to start a new page without cutting through text. */
function blankRowNear(canvas: HTMLCanvasElement, target: number, reach: number): number {
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const from = Math.max(1, target - reach);
  const block = ctx.getImageData(0, from, canvas.width, target - from + 1).data;
  for (let y = target - from; y >= 0; y--) {
    let blank = true;
    for (let x = 0, i = y * canvas.width * 4; x < canvas.width; x += 3, i += 12) {
      if (block[i] < 245 || block[i + 1] < 245 || block[i + 2] < 245) { blank = false; break; }
    }
    if (blank) return from + y;
  }
  return target;
}

const toJpeg = (canvas: HTMLCanvasElement) =>
  new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not render the PDF page.'))), 'image/jpeg', 0.95));

/** The bill element as a PDF: A4 pages (a long bill continues on the next page) or one 80 mm slip. */
export async function elementToPdfBlob(source: HTMLElement, opts: { format: 'A4' | 'Thermal'; title: string }): Promise<Blob> {
  const slip = opts.format === 'Thermal';
  const margin = slip ? MARGIN_SLIP_PT : MARGIN_A4_PT;
  const pageWidthPt = slip ? SLIP_WIDTH_PT : A4.width;
  // The bill is drawn at its print width (190 mm on A4, 74 mm on the slip), so the type is the size Print gives.
  const canvas = await captureElement(source, Math.round((slip ? 74 : 190) * MM), 3);
  const pages: PdfPage[] = [];
  if (slip) {
    pages.push({ jpeg: new Uint8Array(await (await toJpeg(canvas)).arrayBuffer()), width: canvas.width, height: canvas.height, size: { width: pageWidthPt, height: (pageWidthPt - margin * 2) * (canvas.height / canvas.width) + margin * 2 }, margin });
  } else {
    const sliceHeight = Math.floor(canvas.width * ((A4.height - margin * 2) / (A4.width - margin * 2)));
    for (let top = 0; top < canvas.height;) {
      const rest = canvas.height - top;
      const height = rest <= sliceHeight ? rest : blankRowNear(canvas, top + sliceHeight, Math.round(sliceHeight * 0.15)) - top;
      const slice = document.createElement('canvas');
      slice.width = canvas.width;
      slice.height = height;
      const ctx = slice.getContext('2d')!;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, slice.width, height);
      ctx.drawImage(canvas, 0, top, canvas.width, height, 0, 0, canvas.width, height);
      pages.push({ jpeg: new Uint8Array(await (await toJpeg(slice)).arrayBuffer()), width: slice.width, height, margin });
      top += height;
    }
  }
  return new Blob([buildPdf(pages, { title: opts.title, margin })], { type: 'application/pdf' });
}
