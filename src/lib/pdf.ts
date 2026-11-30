/**
 * A minimal PDF writer for images: each page is one JPEG, so an invoice drawn on a canvas becomes a PDF with no library.
 * Pages are A4 portrait; the image is scaled to the page width inside a margin.
 */

/** One JPEG page. `size` (points) and `margin` override the A4 page and the default margin, for example for an 80 mm slip. */
export interface PdfPage { jpeg: Uint8Array; width: number; height: number; size?: { width: number; height: number }; margin?: number }

export const A4 = { width: 595.28, height: 841.89 };

const ascii = (s: string) => {
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i) & 0xff;
  return out;
};

/** Text for a PDF string: plain ASCII, with the characters that have a meaning inside (...) escaped. */
const pdfText = (s: string) => s.replace(/[^\x20-\x7e]/g, '?').replace(/([\\()])/g, '\\$1');

export function buildPdf(pages: PdfPage[], opts: { title?: string; margin?: number } = {}): Uint8Array {
  if (!pages.length) throw new Error('A PDF needs at least one page.');
  const margin = opts.margin ?? 24;
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let length = 0;
  const push = (data: Uint8Array | string) => {
    const bytes = typeof data === 'string' ? ascii(data) : data;
    chunks.push(bytes);
    length += bytes.length;
  };
  const object = (n: number, parts: (Uint8Array | string)[]) => {
    offsets[n] = length;
    push(`${n} 0 obj\n`);
    for (const p of parts) push(p);
    push('\nendobj\n');
  };

  push('%PDF-1.4\n%\xe2\xe3\xcf\xd3\n');
  const infoNo = 3 + pages.length * 3;
  object(1, ['<< /Type /Catalog /Pages 2 0 R >>']);
  object(2, [`<< /Type /Pages /Kids [${pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] /Count ${pages.length} >>`]);
  pages.forEach((page, i) => {
    const pageNo = 3 + i * 3, contentNo = pageNo + 1, imageNo = pageNo + 2;
    const size = page.size ?? A4;
    const pageMargin = page.margin ?? margin;
    const drawW = size.width - pageMargin * 2;
    const drawH = drawW * (page.height / page.width);
    const x = pageMargin, y = size.height - pageMargin - drawH;
    const content = `q ${drawW.toFixed(2)} 0 0 ${drawH.toFixed(2)} ${x.toFixed(2)} ${y.toFixed(2)} cm /Im0 Do Q`;
    object(pageNo, [`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${size.width.toFixed(2)} ${size.height.toFixed(2)}] /Resources << /XObject << /Im0 ${imageNo} 0 R >> >> /Contents ${contentNo} 0 R >>`]);
    object(contentNo, [`<< /Length ${content.length} >>\nstream\n${content}\nendstream`]);
    object(imageNo, [
      `<< /Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.jpeg.length} >>\nstream\n`,
      page.jpeg,
      '\nendstream',
    ]);
  });
  object(infoNo, [`<< /Title (${pdfText(opts.title || 'Invoice')}) /Producer (Jiya Opticals) >>`]);

  const xref = length;
  push(`xref\n0 ${infoNo + 1}\n0000000000 65535 f \n`);
  for (let n = 1; n <= infoNo; n++) push(`${String(offsets[n]).padStart(10, '0')} 00000 n \n`);
  push(`trailer\n<< /Size ${infoNo + 1} /Root 1 0 R /Info ${infoNo} 0 R >>\nstartxref\n${xref}\n%%EOF\n`);

  const out = new Uint8Array(length);
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.length; }
  return out;
}
