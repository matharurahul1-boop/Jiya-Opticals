import { SUGGESTED_CONTACT_LENS_BRANDS, SUGGESTED_EYEWEAR_BRANDS } from './gst';
import { LENS_COMPANIES } from './lens';

const GROUPS: string[][] = [['Frames', 'Sunglasses'], ['Contact Lens'], ['Eyewear Lens', 'Goggles Lens']];

/** The categories whose brands belong together: frames and sunglasses share brands, so do the two kinds of lens. */
const groupOf = (category: string) => GROUPS.find((g) => g.includes(category)) || [category];

const starter = (category: string): string[] =>
  category === 'Contact Lens' ? SUGGESTED_CONTACT_LENS_BRANDS
    : category === 'Eyewear Lens' || category === 'Goggles Lens' ? LENS_COMPANIES
      : category === 'Frames' || category === 'Sunglasses' ? SUGGESTED_EYEWEAR_BRANDS
        : [];

/**
 * Brands to offer while typing a material's brand: the starter list plus every brand already used on a material
 * of the same kind, so a brand typed once is there the next time. Spelling follows what the shop typed;
 * "ray-ban" and "Ray-Ban" count as one. Sorted A to Z.
 */
export function brandSuggestions(category: string, products: { category: string; brand?: string }[]): string[] {
  const kinds = groupOf(category);
  const seen = new Map<string, string>();
  for (const p of products) {
    const brand = (p.brand || '').trim().replace(/\s+/g, ' ');
    if (brand && kinds.includes(p.category) && !seen.has(brand.toLowerCase())) seen.set(brand.toLowerCase(), brand);
  }
  for (const brand of starter(category)) if (!seen.has(brand.toLowerCase())) seen.set(brand.toLowerCase(), brand);
  return Array.from(seen.values()).sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }));
}
