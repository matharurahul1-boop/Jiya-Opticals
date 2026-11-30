/** Checks for editing a saved bill's number and date. Returns the problem in plain words, or null when it is fine. */
export function invoiceDetailsProblem(opts: {
  id: string;
  invoiceNo: string;
  date: string;
  today: string;
  others: { id: string; invoiceNo: string }[];
}): string | null {
  const no = opts.invoiceNo.trim();
  if (!no) return 'Enter the invoice number.';
  if (no.length > 40) return 'The invoice number can be at most 40 characters.';
  if (/[\u0000-\u001f]/.test(no)) return 'The invoice number has characters that cannot be used.';
  if (opts.others.some((o) => o.id !== opts.id && o.invoiceNo.trim().toLowerCase() === no.toLowerCase())) return 'Another bill already uses this number. Choose a different one.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(opts.date)) return 'Choose the bill date.';
  const parsed = new Date(`${opts.date}T00:00:00`);
  if (Number.isNaN(parsed.getTime()) || parsed.toLocaleDateString('en-CA') !== opts.date) return 'This date does not exist.';
  if (opts.date < '2000-01-01') return 'Choose a date after 1 January 2000.';
  if (opts.date > opts.today) return 'The bill date cannot be in the future.';
  return null;
}
