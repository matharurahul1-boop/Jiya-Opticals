import test from 'node:test';
import assert from 'node:assert/strict';
import { materialRows, rowInShop } from '../src/lib/catalog';
import type { Product } from '../src/types';

const row = (id: string, shopId: string, stockQty: number) => ({ id, catalogId: 'cat-rb', shopId, barcode: 'RB-1', name: 'Ray-Ban', category: 'Frames', stockQty } as Product);
const products = [row('a1', 'centre-1', 10), row('a2', 'centre-2', 20), { ...row('z', 'centre-2', 5), catalogId: 'cat-other', barcode: 'OT-1' } as Product];

test('a view for one shop lists only that shop\'s stock of the material', () => {
  assert.deepEqual(materialRows(products, products[0], 'centre-2').map((r) => r.stockQty), [20]);
  assert.deepEqual(materialRows(products, products[0], 'centre-1').map((r) => r.stockQty), [10]);
  assert.deepEqual(materialRows(products, products[0], 'all').map((r) => r.stockQty), [10, 20], 'the all-shops view still lists every shop');
});

test('a scan or search that finds the Centre 1 row shows Centre 2\'s stock when Centre 2 is the shop in use', () => {
  const found = products[0]; // the first row found is Centre 1's, with 10 pieces
  assert.equal(rowInShop(products, found, 'centre-2').stockQty, 20);
  assert.equal(rowInShop(products, found, 'all'), found);
  assert.equal(rowInShop(products, found, 'centre-9'), found, 'a shop without a row falls back to the row found');
});
