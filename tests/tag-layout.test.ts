import test from 'node:test';
import assert from 'node:assert/strict';
import { layoutStrip, stripSvgInner, tagDetail, CHAR_WIDTH, mm } from '../src/lib/tagLayout';
import { buildTspl } from '../src/lib/tspl';

const opts = { width: 100, height: 15, leftMargin: 33 };
const photo = { brand: 'Calvin Klein Jeans', model: 'CKJ24620S', detail: '001 - 53-18-140', mrp: 7890, code: 'SG00016-001' };
const width = (t: { text: string; font: '2' | '3' }) => t.text.length * CHAR_WIDTH[t.font];

test('the whole brand and model are kept when they fit, in a smaller font if that is what it takes', () => {
  const l = layoutStrip(photo, opts);
  const brand = l.texts.find((t) => t.text === 'CALVIN KLEIN JEANS')!;
  const model = l.texts.find((t) => t.text === 'CKJ24620S')!;
  const mrp = l.texts.find((t) => t.text.startsWith('MRP.'))!;
  assert.ok(brand && model, 'nothing is cut off');
  assert.ok(brand.x + width(brand) < model.x, 'brand and model do not touch');
  assert.ok(model.x + width(model) <= mrp.x - mm(2) + 1, 'the model ends before the MRP');
  const short = layoutStrip({ ...photo, brand: 'Ray-Ban', model: 'RB 3025' }, opts);
  assert.equal(short.texts.find((t) => t.text === 'RAY-BAN')!.font, '3', 'a short brand keeps the larger font');
});

test('a model too long for the row is shortened, never the brand', () => {
  const l = layoutStrip({ ...photo, model: 'CKJ24620S EXTRA LONG MODEL NAME 2026' }, opts);
  assert.ok(l.texts.some((t) => t.text === 'CALVIN KLEIN JEANS'));
  const model = l.texts.find((t) => t.text.startsWith('CKJ'))!;
  assert.ok(model.text.length < 'CKJ24620S EXTRA LONG MODEL NAME 2026'.length);
  const mrp = l.texts.find((t) => t.text.startsWith('MRP.'))!;
  assert.ok(model.x + width(model) <= mrp.x - mm(2) + 1);
});

test('the colour and size sit at the right under the barcode, well apart from the printed code', () => {
  const l = layoutStrip(photo, opts);
  const detail = l.texts.find((t) => t.text === '001 - 53-18-140')!;
  assert.ok(detail, 'colour and size are told apart by " - "');
  const barEnd = l.barcode.x + (11 + 2) * 11 * l.barcode.narrow + 13 * l.barcode.narrow;
  assert.equal(detail.x + width(detail), barEnd, 'right edge lines up with the end of the barcode');
  assert.ok(detail.x - (l.codeText.x + 'SG00016-001'.length * 16) >= mm(3), 'at least 3 mm between the code text and the colour');
  assert.equal(detail.y, l.codeText.y);
});

test('colour and size, or a contact lens power, are joined with a dash', () => {
  assert.equal(tagDetail({ category: 'Sunglasses', color: '001', size: '53-18-140' }), '001 - 53-18-140');
  assert.equal(tagDetail({ category: 'Frames', color: ' BLACK ', size: '' }), 'BLACK');
  assert.equal(tagDetail({ category: 'Frames', color: '', size: '' }), '');
  assert.equal(tagDetail({ category: 'Contact Lens', power: '-2.50', baseCurve: '8.6', expiry: '2027-05', color: '' }), 'PWR -2.50 - BC 8.6 - EXP 2027-05');
});

test('the preview, the browser print and the printer file all show the same words', () => {
  const l = layoutStrip(photo, opts);
  const svg = stripSvgInner(l);
  const job = buildTspl({ layout: 'strip', ...opts, gap: 3, labels: [{ ...photo, shop: 'Jiya' }] });
  for (const t of l.texts) {
    assert.ok(svg.includes(`>${t.text}</text>`), `preview shows ${t.text}`);
    assert.ok(job.includes(`TEXT ${t.x},${t.y},"${t.font}",0,1,1,"${t.text}"`), `printer file has ${t.text}`);
  }
  assert.ok(svg.includes('>SG00016-001</text>'));
});
