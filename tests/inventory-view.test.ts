import test from 'node:test';
import assert from 'node:assert/strict';
import { groupByMaterial, isStockedHere, savedModel, savedValues } from '../src/lib/inventoryView';
import type { Product } from '../src/types';

const p = (o: Partial<Product>) => ({ id: 'prod-1', catalogId: 'c1', shopId: 's1', barcode: 'B', name: 'Frame', brand: 'Ray-Ban', modelNo: 'RB 7170', category: 'Frames', color: 'BLK', size: '52', location: 'Rack A-1', stockQty: 0, ...o } as Product);

test('a centre does not list the empty row of another centre\'s material, until it gets stock or a bill', () => {
  const empty = p({ id: 'stock:c1:s2', shopId: 's2' });
  assert.equal(isStockedHere(empty, new Set()), false);
  assert.equal(isStockedHere({ ...empty, stockQty: 1 }, new Set()), true);
  assert.equal(isStockedHere(empty, new Set([empty.id])), true);
  assert.equal(isStockedHere(p({}), new Set()), true, 'a material made in this centre stays, even at 0');
});

test('rows are grouped by material in order of first appearance', () => {
  const groups = groupByMaterial([p({ id: 'a', catalogId: 'x' }), p({ id: 'b', catalogId: 'y' }), p({ id: 'c', catalogId: 'x', shopId: 's2' })]);
  assert.deepEqual(groups.map((g) => [g.id, g.rows.map((r) => r.id)]), [['x', ['a', 'c']], ['y', ['b']]]);
});

test('dropdown values come newest first without repeats, and a saved model can be looked up', () => {
  const list = [p({ color: 'GOLD' }), p({ color: 'BLK' }), p({ color: 'gold' }), p({ color: '' })];
  assert.deepEqual(savedValues(list, 'color'), ['GOLD', 'BLK']);
  const mine = p({ id: 'prod-9', shopId: 's2', location: 'Rack C' });
  const found = savedModel([p({ id: 'stock:c1:s2', shopId: 's2' }), p({}), mine], { category: 'Frames', brand: 'ray-ban', modelNo: ' rb 7170 ', shopId: 's2' });
  assert.equal(found, mine);
  assert.equal(savedModel(list, { category: 'Sunglasses', brand: '', modelNo: 'RB 7170' }), undefined);
  assert.equal(savedModel(list, { category: 'Frames', brand: '', modelNo: '' }), undefined);
});
