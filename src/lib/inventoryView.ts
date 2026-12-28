import type { Product } from '../types';
import { catalogKey } from './catalog';

/**
 * Whether a shop really carries a material. Every material gets an empty row (id "stock:…") in each other shop;
 * such a row counts only once it has stock, or a bill or purchase of that shop names it.
 */
export const isStockedHere = (p: Product, usedIds: Set<string>) => !p.id.startsWith('stock:') || p.stockQty > 0 || usedIds.has(p.id);

/** The stock rows of each material, in the order the materials first appear (one pass, however long the list). */
export function groupByMaterial(products: Product[]): { id: string; rows: Product[] }[] {
  const groups = new Map<string, Product[]>();
  for (const p of products) {
    const key = catalogKey(p);
    const rows = groups.get(key);
    if (rows) rows.push(p); else groups.set(key, [p]);
  }
  return Array.from(groups, ([id, rows]) => ({ id, rows }));
}

/** Values already saved on materials, newest first and without repeats, for the dropdowns of the material form. */
export function savedValues(products: Product[], field: 'name' | 'modelNo' | 'color' | 'size' | 'location', match: (p: Product) => boolean = () => true, limit = 80): string[] {
  const seen = new Map<string, string>();
  for (const p of products) {
    const value = (p[field] || '').trim();
    if (value && !seen.has(value.toLowerCase()) && match(p)) seen.set(value.toLowerCase(), value);
    if (seen.size >= limit) break;
  }
  return Array.from(seen.values());
}

/** A saved material of this model (same category, and the same brand if one is typed), preferring the given shop's row. */
export function savedModel(products: Product[], want: { category: string; brand: string; modelNo: string; shopId?: string }): Product | undefined {
  const model = want.modelNo.trim().toLowerCase();
  const brand = want.brand.trim().toLowerCase();
  if (!model) return undefined;
  const same = products.filter((p) => p.category === want.category && (p.modelNo || '').trim().toLowerCase() === model && (!brand || (p.brand || '').trim().toLowerCase() === brand));
  return same.find((p) => p.shopId === want.shopId && !p.id.startsWith('stock:')) ?? same.find((p) => !p.id.startsWith('stock:')) ?? same[0];
}
