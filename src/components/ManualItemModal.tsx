import { useState } from 'react';
import { X } from 'lucide-react';
import type { InvoiceItem } from '../types';

import { COATINGS, INDEXES, LENS_COMPANIES as COMPANIES, LENS_TYPES } from '../lib/lens';
import { brandSuggestions } from '../lib/brands';
import { savedValues } from '../lib/inventoryView';
import { defaultHsn } from '../lib/gst';
import { useApp } from '../context/AppContext';

/** A frame or lens typed in at billing time: made-to-order lenses, or a frame that is not in Inventory. No stock is deducted. */
export function ManualItemModal({ onAdd, onClose }: { onAdd: (item: InvoiceItem) => void; onClose: () => void }) {
  const { allProducts } = useApp();
  const [kind, setKind] = useState<'Frame' | 'Lens'>('Frame');
  const isFrame = kind === 'Frame';
  const [company, setCompany] = useState('');
  const [model, setModel] = useState('');
  const [colour, setColour] = useState('');
  const [size, setSize] = useState('');
  const [lensType, setLensType] = useState(LENS_TYPES[0]);
  const [coating, setCoating] = useState('');
  const [index, setIndex] = useState('');
  const [power, setPower] = useState('');
  const [note, setNote] = useState('');
  const [qty, setQty] = useState(1);
  const [rate, setRate] = useState(0);
  const [discount, setDiscount] = useState(0);
  const [error, setError] = useState('');

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!company.trim()) { setError('Enter the company / brand name.'); return; }
    if (!Number.isInteger(qty) || qty < 1) { setError('Quantity must be a whole number, at least 1.'); return; }
    if (!Number.isFinite(rate) || rate <= 0) { setError('Enter the rate.'); return; }
    const pct = Math.max(0, Math.min(100, discount || 0));
    const total = Number((rate * qty - (rate * qty * pct) / 100).toFixed(2));
    const name = isFrame
      ? [company.trim(), 'Frame', colour.trim() && `Colour ${colour.trim()}`, size.trim()].filter(Boolean).join(' · ')
      : [company.trim(), lensType !== 'Other' ? `${lensType} lens` : 'Lens', index && `Index ${index}`, coating.trim()].filter(Boolean).join(' · ');
    const details = [!isFrame && power.trim() && `Power: ${power.trim()}`, note.trim()].filter(Boolean).join(' — ');
    onAdd({
      productId: `custom:${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      barcode: '',
      name,
      category: isFrame ? 'Frames' : 'Eyewear Lens',
      hsnCode: isFrame ? defaultHsn('Frames') : '9001',
      frameModel: isFrame ? model.trim() || undefined : undefined,
      qty,
      unitPrice: rate,
      discountPercent: pct,
      taxableAmount: total,
      gstRate: 0,
      cgstAmount: 0,
      sgstAmount: 0,
      igstAmount: 0,
      totalAmount: total,
      lensDetails: details || undefined,
    });
  };

  const field = 'w-full border border-stone-300 rounded-lg p-2 bg-white';
  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center p-3 z-50 overflow-y-auto" role="dialog" aria-modal="true" aria-label="Add frame or lens manually">
      <form onSubmit={submit} className="bg-white border border-stone-200 rounded-2xl max-w-md w-full shadow-2xl p-5 space-y-3 text-xs">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h3 className="font-bold text-stone-900 text-base">Add frame / lens manually</h3>
            <p className="text-stone-500 mt-0.5">For a frame not in Inventory, or a made-to-order lens. No stock is deducted.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="p-1.5 text-stone-400 hover:text-stone-700 bg-stone-100 rounded-lg shrink-0"><X className="w-4 h-4" /></button>
        </div>

        <div className="grid grid-cols-2 gap-2" role="group" aria-label="Item type">
          {(['Frame', 'Lens'] as const).map((k) => (
            <button key={k} type="button" aria-pressed={kind === k} onClick={() => { if (kind !== k) { setKind(k); setCompany(''); setError(''); } }} className={'py-2 rounded-lg border font-bold cursor-pointer ' + (kind === k ? 'bg-amber-600 border-amber-600 text-white' : 'bg-white border-stone-300 text-stone-700')}>{k}</button>
          ))}
        </div>

        <label className="block">{isFrame ? 'Brand *' : 'Company / brand *'}
          <input list="manual-brands" className={field} value={company} onChange={(e) => setCompany(e.target.value)} placeholder={isFrame ? 'e.g. Ray-Ban' : 'e.g. Essilor'} autoFocus />
          <datalist id="manual-brands">{(isFrame ? brandSuggestions('Frames', allProducts) : COMPANIES).map((c) => <option key={c} value={c} />)}</datalist>
        </label>
        {isFrame && (
          <div className="grid grid-cols-3 gap-3">
            <label className="block">Model no.
              <input list="manual-models" className={field} value={model} onChange={(e) => setModel(e.target.value)} placeholder="RB 3025" />
              <datalist id="manual-models">{savedValues(allProducts, 'modelNo', (p) => p.category === 'Frames', 500).map((v) => <option key={v} value={v} />)}</datalist>
            </label>
            <label className="block">Colour
              <input list="manual-colours" className={field} value={colour} onChange={(e) => setColour(e.target.value)} placeholder="Black" />
              <datalist id="manual-colours">{savedValues(allProducts, 'color', (p) => p.category === 'Frames').map((v) => <option key={v} value={v} />)}</datalist>
            </label>
            <label className="block">Size
              <input className={field} value={size} onChange={(e) => setSize(e.target.value)} placeholder="52-18-140" />
            </label>
          </div>
        )}
        {!isFrame && (<>
        <div className="grid grid-cols-2 gap-3">
          <label className="block">Lens type
            <select className={field} value={lensType} onChange={(e) => setLensType(e.target.value)}>{LENS_TYPES.map((x) => <option key={x}>{x}</option>)}</select>
          </label>
          <label className="block">Index
            <input list="lens-indexes" className={field} value={index} onChange={(e) => setIndex(e.target.value)} placeholder="1.56" inputMode="decimal" />
            <datalist id="lens-indexes">{INDEXES.map((x) => <option key={x} value={x} />)}</datalist>
          </label>
        </div>
        <label className="block">Coating
          <input list="lens-coatings" className={field} value={coating} onChange={(e) => setCoating(e.target.value)} placeholder="e.g. Blue Guard" />
          <datalist id="lens-coatings">{COATINGS.map((x) => <option key={x} value={x} />)}</datalist>
        </label>
        <label className="block">Power (optional)
          <input className={field} value={power} onChange={(e) => setPower(e.target.value)} placeholder="R -1.00 / L -1.25" />
        </label>
        </>)}
        <label className="block">Note (optional)
          <input className={field} value={note} onChange={(e) => setNote(e.target.value)} />
        </label>
        <div className="grid grid-cols-3 gap-3">
          <label className="block">Qty
            <input type="number" min={1} className={field} value={qty} onChange={(e) => setQty(Math.floor(Number(e.target.value) || 0))} />
          </label>
          <label className="block">Rate (₹) *
            <input type="number" min={0} step="any" className={field} value={rate || ''} onChange={(e) => setRate(Number(e.target.value) || 0)} />
          </label>
          <label className="block">Discount %
            <input type="number" min={0} max={100} step="any" className={field} value={discount || ''} onChange={(e) => setDiscount(Number(e.target.value) || 0)} />
          </label>
        </div>
        {error && <p role="alert" className="text-red-700">{error}</p>}
        <div className="flex gap-2 pt-1">
          <button type="button" onClick={onClose} className="flex-1 py-2.5 rounded-lg border font-bold">Cancel</button>
          <button className="flex-1 py-2.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white font-bold">Add to bill</button>
        </div>
      </form>
    </div>
  );
}
