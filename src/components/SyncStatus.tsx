import React, { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useApp } from '../context/AppContext';

/**
 * Cloud only: shows when this screen last matched the server and lets anyone pull the latest data at once,
 * for example to see what an admin or another shop just changed. Saves and checks also run by themselves.
 */
export function SyncStatus({ compact = false, className = '' }: { compact?: boolean; className?: string }) {
  const { ownerId, saveStatus, syncedAt, syncNow, language } = useApp();
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  useEffect(() => {
    if (!note) return;
    const timer = window.setTimeout(() => setNote(''), 4000);
    return () => window.clearTimeout(timer);
  }, [note]);
  if (!ownerId) return null;

  const hi = language === 'HI';
  const saved = saveStatus === 'Saved to Supabase';
  const saving = saveStatus === 'Saving…';
  const time = syncedAt ? syncedAt.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true }) : '';
  const label = saving ? (hi ? 'सेव हो रहा है…' : 'Saving…') : saved ? (time ? (hi ? `सिंक ${time}` : `Synced ${time}`) : (hi ? 'सिंक हो गया' : 'Synced')) : (hi ? 'सेव नहीं हुआ' : 'Not saved');
  const press = async () => {
    if (busy) return;
    setBusy(true);
    setNote('');
    const result = await syncNow();
    setBusy(false);
    setNote(
      result === 'applied' ? (hi ? 'नया डेटा आ गया' : 'Updated with the latest data')
        : result === 'same' ? (hi ? 'पहले से अप-टू-डेट' : 'Already up to date')
          : result === 'conflict' ? (hi ? 'पेज रीलोड करें' : 'Reload this page to continue')
            : (hi ? 'थोड़ी देर बाद फिर दबाएँ' : 'Try again in a moment')
    );
  };
  const dot = <span aria-hidden="true" className={'inline-block w-2 h-2 rounded-full shrink-0 ' + (saved ? 'bg-emerald-500' : saving ? 'bg-amber-500' : 'bg-red-500')} />;
  const title = hi ? 'सर्वर से ताज़ा डेटा लाएँ' : 'Get the latest data from the server';

  if (compact) {
    return (
      <button type="button" onClick={press} disabled={busy} title={`${label} · ${title}`} aria-label={title} className={'relative w-full h-9 flex items-center justify-center rounded-xl border border-stone-200 bg-white text-stone-600 hover:bg-stone-50 cursor-pointer disabled:opacity-60 ' + className}>
        <RefreshCw className={'w-4 h-4 ' + (busy ? 'animate-spin' : '')} />
        <span className="absolute top-1 right-1">{dot}</span>
      </button>
    );
  }
  return (
    <div className={'rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs text-stone-600 ' + className}>
      <div className="flex items-center gap-2">
        {dot}
        <span className="flex-1 min-w-0 truncate font-medium" role="status">{label}</span>
        <button type="button" onClick={press} disabled={busy} title={title} className="flex items-center gap-1 font-semibold text-amber-800 hover:text-amber-900 cursor-pointer disabled:opacity-60">
          <RefreshCw className={'w-3.5 h-3.5 ' + (busy ? 'animate-spin' : '')} />
          {hi ? 'रिफ्रेश' : 'Refresh'}
        </button>
      </div>
      {note && <p className="mt-1 text-[11px] text-stone-500" role="status">{note}</p>}
    </div>
  );
}
