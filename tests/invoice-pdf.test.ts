import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPdf, A4 } from '../src/lib/pdf';
import { invoiceDetailsProblem } from '../src/lib/invoiceDetails';

// A 1 x 1 white JPEG.
const JPEG = Uint8Array.from(Buffer.from('/9j/4AAQSkZJRgABAQEASABIAAD/2wBDAP//////////////////////////////////////////////////////////////////////////////////////wgALCAABAAEBAREA/8QAFBABAAAAAAAAAAAAAAAAAAAAAP/aAAgBAQABPxA=', 'base64'));
const text = (bytes: Uint8Array) => Buffer.from(bytes).toString('latin1');

test('the PDF has a valid header, page tree and a cross-reference table that points at every object', () => {
  const pdf = buildPdf([{ jpeg: JPEG, width: 820, height: 1000 }, { jpeg: JPEG, width: 820, height: 400 }], { title: 'Invoice JO/26-27/C1/001 (test)' });
  const s = text(pdf);
  assert.ok(s.startsWith('%PDF-1.4'));
  assert.ok(s.trimEnd().endsWith('%%EOF'));
  assert.match(s, /\/Count 2/);
  assert.match(s, /\/Title \(Invoice JO\/26-27\/C1\/001 \\\(test\\\)\)/, 'parentheses in the title are escaped');
  const startxref = Number(s.match(/startxref\n(\d+)\n/)![1]);
  assert.ok(s.slice(startxref).startsWith('xref\n'));
  const size = Number(s.match(/\/Size (\d+)/)![1]);
  const entries = s.slice(startxref).split('\n').slice(3, 3 + size - 1);
  assert.equal(entries.length, size - 1);
  entries.forEach((entry, i) => {
    const offset = Number(entry.slice(0, 10));
    assert.ok(s.slice(offset).startsWith(`${i + 1} 0 obj`), `object ${i + 1} sits at its offset`);
  });
  const stream = s.indexOf('/Length ' + JPEG.length);
  assert.ok(stream > 0, 'the image length is recorded');
});

test('the image is scaled to the A4 width inside the margin and placed from the top', () => {
  const pdf = text(buildPdf([{ jpeg: JPEG, width: 820, height: 1000 }], { margin: 24 }));
  const drawW = A4.width - 48;
  const drawH = drawW * (1000 / 820);
  assert.ok(pdf.includes(`q ${drawW.toFixed(2)} 0 0 ${drawH.toFixed(2)} 24.00 ${(A4.height - 24 - drawH).toFixed(2)} cm /Im0 Do Q`));
  assert.throws(() => buildPdf([]));
});

const base = { id: 'a', invoiceNo: 'JO/26-27/C1/005', date: '2026-11-20', today: '2026-11-30', others: [{ id: 'a', invoiceNo: 'JO/26-27/C1/005' }, { id: 'b', invoiceNo: 'JO/26-27/C1/006' }] };

test('an invoice number and date are accepted when they are new, valid and not in the future', () => {
  assert.equal(invoiceDetailsProblem(base), null);
  assert.equal(invoiceDetailsProblem({ ...base, invoiceNo: ' JO/26-27/C1/009 ', date: '2026-11-30' }), null);
  assert.equal(invoiceDetailsProblem({ ...base, invoiceNo: 'JO/26-27/C1/005' }), null, 'keeping its own number is fine');
});

test('a number already used by another bill, an empty number, and bad dates are refused with a clear message', () => {
  assert.match(invoiceDetailsProblem({ ...base, invoiceNo: 'jo/26-27/c1/006' })!, /already uses/);
  assert.match(invoiceDetailsProblem({ ...base, invoiceNo: '   ' })!, /Enter the invoice number/);
  assert.match(invoiceDetailsProblem({ ...base, invoiceNo: 'X'.repeat(41) })!, /at most 40/);
  assert.match(invoiceDetailsProblem({ ...base, date: '' })!, /Choose the bill date/);
  assert.match(invoiceDetailsProblem({ ...base, date: '2026-02-30' })!, /does not exist/);
  assert.match(invoiceDetailsProblem({ ...base, date: '2026-12-01' })!, /future/);
  assert.match(invoiceDetailsProblem({ ...base, date: '1999-05-05' })!, /after 1 January 2000/);
});

test('a page can have its own size and margin, such as an 80 mm slip', () => {
  const pdf = text(buildPdf([{ jpeg: JPEG, width: 840, height: 2000, size: { width: 226.77, height: 600 }, margin: 8.5 }]));
  assert.ok(pdf.includes('/MediaBox [0 0 226.77 600.00]'));
  const drawW = 226.77 - 17;
  const drawH = drawW * (2000 / 840);
  assert.ok(pdf.includes(`q ${drawW.toFixed(2)} 0 0 ${drawH.toFixed(2)} 8.50 ${(600 - 8.5 - drawH).toFixed(2)} cm /Im0 Do Q`));
});
