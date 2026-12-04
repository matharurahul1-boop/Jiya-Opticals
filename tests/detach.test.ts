import test from 'node:test';
import assert from 'node:assert/strict';
import { applyStockMovement, detachFromRecords, isCustomItem, recordsUsing } from '../src/lib/catalog';
import type { Product } from '../src/types';

const line = (productId: string, total: number) => ({ productId, name: `Item ${productId}`, barcode: `BC-${productId}`, qty: 1, unitPrice: total, totalAmount: total });
const bills = [
  { id: 'b1', netPayable: 3000, items: [line('p1', 1000), line('p2', 2000)] },
  { id: 'b2', netPayable: 500, items: [line('p3', 500)] },
];

test('bills and purchases that name a material are found', () => {
  assert.deepEqual(recordsUsing(bills, ['p1']).map((b) => b.id), ['b1']);
  assert.deepEqual(recordsUsing(bills, ['p1', 'p3']).map((b) => b.id), ['b1', 'b2']);
  assert.deepEqual(recordsUsing(bills, ['zzz']), []);
});

test('deleting a material keeps every saved bill the same: the line stays, only its link to Inventory goes', () => {
  const after = detachFromRecords(bills, ['p1']);
  const b1 = after[0];
  assert.equal(b1.netPayable, 3000, 'the bill total is untouched');
  assert.deepEqual(b1.items.map((i) => i.totalAmount), [1000, 2000]);
  assert.equal(b1.items[0].name, 'Item p1');
  assert.equal(b1.items[0].barcode, 'BC-p1');
  assert.equal(b1.items[0].productId, 'custom:removed-p1');
  assert.ok(isCustomItem(b1.items[0].productId), 'it is now a plain line, like a lens typed in at billing');
  assert.equal(b1.items[1].productId, 'p2', 'other items stay linked');
  assert.equal(after[1], bills[1], 'bills that do not use the material are not copied');
  assert.equal(bills[0].items[0].productId, 'p1', 'the original list is not changed');
  assert.deepEqual(recordsUsing(after, ['p1']), []);
});

test('a plain line no longer touches stock, so editing or deleting that bill later is safe', () => {
  const products = [{ id: 'p2', shopId: 's1', stockQty: 5 }] as Product[];
  const bill = detachFromRecords(bills, ['p1'])[0];
  const restored = applyStockMovement(products, 's1', bill.items.map((i) => ({ productId: i.productId, qty: i.qty })).filter((i) => i.productId !== 'p2'), 1);
  assert.equal(restored[0].stockQty, 5, 'removed items never add stock back');
});
