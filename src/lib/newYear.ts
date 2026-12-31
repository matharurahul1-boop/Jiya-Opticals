/** Today on the user's own calendar, as YYYY-MM-DD (never the UTC date of toISOString). */
export const localDay = (d: Date = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** The year to celebrate when the Festival API says a New Year is on ("new-year-2027" -> "2027"), else null. */
export function newYearFrom(reply: unknown): string | null {
  const id = (reply as { festival?: { id?: unknown } } | null)?.festival?.id;
  const match = typeof id === 'string' ? id.match(/^new-year-(\d{4})$/) : null;
  return match ? match[1] : null;
}

/** `?festival=…` on the page address (before or after a #), used to preview a festival. */
export const previewFestival = (search: string, hash = '') =>
  (new URLSearchParams(search).get('festival') || new URLSearchParams(hash.split('?')[1] || '').get('festival') || '').trim();
