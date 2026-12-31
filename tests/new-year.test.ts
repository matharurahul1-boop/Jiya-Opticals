import test from 'node:test';
import assert from 'node:assert/strict';
import { localDay, newYearFrom, previewFestival } from '../src/lib/newYear';

test('the date sent is the local calendar day, not the UTC one', () => {
  assert.equal(localDay(new Date(2027, 0, 1, 0, 5)), '2027-01-01');
  assert.equal(localDay(new Date(2026, 11, 31, 23, 55)), '2026-12-31');
});

test('only a New Year reply turns the design on, with the year from its id', () => {
  assert.equal(newYearFrom({ festival: { id: 'new-year-2027' } }), '2027');
  assert.equal(newYearFrom({ festival: { id: 'diwali-2026' } }), null);
  assert.equal(newYearFrom({ festival: null }), null);
  assert.equal(newYearFrom(null), null);
});

test('the preview name is read from the address', () => {
  assert.equal(previewFestival('?festival=new-year-2027'), 'new-year-2027');
  assert.equal(previewFestival('', '#/x?festival=diwali'), 'diwali');
  assert.equal(previewFestival(''), '');
});
