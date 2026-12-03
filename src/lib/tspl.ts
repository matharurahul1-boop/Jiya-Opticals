import type { TagLayout } from './tags';
import { clean, layoutStrip, mm, modules } from './tagLayout';

export interface TsplLabel { brand: string; model: string; detail: string; shop: string; mrp: number; code: string }
export interface TsplOptions { layout: TagLayout; width: number; height: number; gap: number; leftMargin: number; /** Print darkness 1-15 (the printer's default scale). */ density?: number; labels: TsplLabel[] }

/**
 * Commands for a TSC label printer, one label per tag. The file can be sent straight to the printer, so the
 * label size, gap and barcode are set by the printer itself and the Windows driver's paper size does not matter.
 */
export function buildTspl(o: TsplOptions): string {
  const W = mm(o.width);
  const H = mm(o.height);
  const out: string[] = [
    `SIZE ${o.width} mm,${o.height} mm`,
    `GAP ${o.gap} mm,0 mm`,
    'DIRECTION 1',
    'REFERENCE 0,0',
    // Slow printing keeps thin bars crisp; darkness can be tuned to the label stock.
    'SPEED 2',
    `DENSITY ${Math.min(15, Math.max(1, Math.round(o.density ?? 8)))}`,
  ];
  for (const l of o.labels) {
    out.push('CLS');
    if (o.layout === 'strip') {
      // The same layout the preview and the browser print draw from, so what is shown is what comes out.
      const layout = layoutStrip(l, o);
      for (const t of layout.texts) out.push(`TEXT ${t.x},${t.y},"${t.font}",0,1,1,"${t.text}"`);
      const b = layout.barcode;
      out.push(`BARCODE ${b.x},${b.y},"128",${b.height},1,0,${b.narrow},${b.narrow},"${b.code}"`);
    } else {
      const narrow = modules(l.code) * 2 <= W - mm(4) ? 2 : 1;
      const barW = modules(l.code) * narrow;
      const barX = Math.max(mm(2), Math.round((W - barW) / 2));
      out.push(`TEXT ${mm(2)},${mm(1.5)},"1",0,1,1,"${clean(l.shop.toUpperCase(), 30)}"`);
      out.push(`TEXT ${mm(2)},${mm(4.5)},"2",0,1,1,"${clean(`${l.brand} ${l.model}`, Math.floor((W - mm(4)) / 12))}"`);
      out.push(`BARCODE ${barX},${mm(9)},"128",${Math.max(24, H - mm(9) - 56)},1,0,${narrow},${narrow},"${clean(l.code, 40)}"`);
      out.push(`TEXT ${mm(2)},${H - mm(4.5)},"3",0,1,1,"MRP ${Math.round(l.mrp)}"`);
    }
    out.push('PRINT 1,1');
  }
  return out.join('\r\n') + '\r\n';
}
