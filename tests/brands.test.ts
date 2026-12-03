import test from 'node:test';
import assert from 'node:assert/strict';
import { brandSuggestions } from '../src/lib/brands';

test('brands the shop has typed before are offered next to the starter list', () => {
  const products = [{ category: 'Frames', brand: 'Zed Optic' }, { category: 'Sunglasses', brand: 'Fastrack' }, { category: 'Frames', brand: ' Zed   Optic ' }, { category: 'Contact Lens', brand: 'Acuvue' }];
  const frames = brandSuggestions('Frames', products);
  assert.ok(frames.includes('Zed Optic') && frames.includes('Fastrack'), 'frames and sunglasses share their brands');
  assert.ok(frames.includes('Ray-Ban') && frames.includes('Arnette'), 'the starter list is still there');
  assert.ok(!frames.includes('Acuvue'), 'contact lens brands stay out of the frame list');
  assert.equal(frames.filter((b) => b === 'Zed Optic').length, 1, 'repeats and extra spaces are merged');
  assert.deepEqual(frames, [...frames].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' })));
});

test('a brand is counted once whatever its letter case, and the shop\'s own spelling wins', () => {
  const list = brandSuggestions('Sunglasses', [{ category: 'Frames', brand: 'RAY-BAN' }]);
  assert.equal(list.filter((b) => b.toLowerCase() === 'ray-ban').length, 1);
  assert.ok(list.includes('RAY-BAN'));
});

test('each kind of material gets its own list', () => {
  assert.ok(brandSuggestions('Contact Lens', [{ category: 'Contact Lens', brand: 'Acuvue' }]).includes('Acuvue'));
  assert.ok(brandSuggestions('Contact Lens', []).includes('Alcon'));
  assert.ok(brandSuggestions('Eyewear Lens', [{ category: 'Goggles Lens', brand: 'Rupa' }]).includes('Rupa'));
  assert.deepEqual(brandSuggestions('MPS', []), []);
  assert.deepEqual(brandSuggestions('Repair', [{ category: 'Repair', brand: 'Local' }]), ['Local']);
});
