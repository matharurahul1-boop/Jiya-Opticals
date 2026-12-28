import { JoinShop } from '../components/JoinShop';
import { OrgSetup } from '../components/OrgSetup';
import { ManagementConsole } from '../components/ManagementConsole';
import { usePlatformAdmin } from './platform';
import { cloudErrorMessage } from './cloudErrors';
import { initialStoreProfile } from '../data/initialData';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from './supabase';

export type Snapshot = Record<string, unknown>;
export interface WorkspaceAccess { ownerId: string; user: import('../types').UserAccount; }
export function CloudWorkspace({ ownerId, children }: { ownerId: string; children: (data: Snapshot, version: number, access: WorkspaceAccess) => React.ReactNode }) {
  const [teams, setTeams] = useState<{ ownerId: string; name: string; role: string }[] | null>(null);
  const [selected, setSelected] = useState('');
  const [row, setRow] = useState<(WorkspaceAccess & { data: Snapshot; version: number }) | null>(null);
  const [error, setError] = useState('');
  // The organization's subscription has ended (server answers SUBSCRIPTION_ENDED).
  const [ended, setEnded] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const onApproved = useCallback(() => setAttempt(n=>n+1), []);
  // Set at sign-up by 'Register new organization' (org = start one, join = join one by code). Classic sign-ups have none.
  const platformAdmin = usePlatformAdmin();
  const [who, setWho] = useState<{ email: string; intent: string; ready: boolean }>({ email: '', intent: '', ready: false });
  useEffect(() => {
    void supabase!.auth.getSession().then(({ data }) => {
      const user = data.session?.user;
      setWho({ email: user?.email || '', intent: String((user?.user_metadata as Record<string, unknown> | undefined)?.intent || ''), ready: true });
    });
  }, []);
  // Whichever store the account can reach is opened straight away. Shop selection happens inside the app.
  useEffect(() => {
    let active = true; setError('');
    supabase!.rpc('optical_team_list').then(({data,error}) => {
      if (!active) return;
      if (error) setError(cloudErrorMessage(error));
      else { setTeams(data); if (data.length) setSelected(data[0].ownerId); }
    });
    return () => { active=false; };
  }, [ownerId,attempt]);
  useEffect(() => {
    if (!selected) return;
    let active=true; setRow(null); setError(''); setEnded(false);
    supabase!.rpc('optical_team_load',{team_owner:selected}).then(({data,error}) => {
      if (!active) return;
      if (error && /SUBSCRIPTION_ENDED/.test(error.message || '')) { setEnded(true); return; }
      if (error) setError(cloudErrorMessage(error)); else setRow(data);
    });
    return () => { active=false; };
  },[selected,attempt]);
  if (row) return <>{children(row.data,row.version,row)}</>;
  if (ended) return <div className="min-h-screen bg-[#f4f8f8] p-6 flex items-center justify-center"><div className="bg-white p-8 rounded-2xl border max-w-lg w-full space-y-4">
    <img src="/brand/logo.svg" alt="" className="w-12 h-12" />
    <h1 className="text-2xl font-bold">Subscription ended</h1>
    <p role="alert">Your organization's free trial or subscription has ended, so access is paused. Your data is safe and nothing has been deleted.</p>
    <p className="text-sm text-stone-600">Contact your software provider to renew. Once they switch your subscription back on, press Refresh to continue.</p>
    <button className="underline mr-4" onClick={()=>setAttempt(n=>n+1)}>Refresh</button>
    <button className="underline" onClick={()=>void supabase!.auth.signOut()}>Sign out</button>
  </div></div>;
  const noAccess = teams && teams.length === 0;
  // A management account with no store of its own opens the management console directly.
  if (noAccess && platformAdmin) return <div className="min-h-screen bg-[#f4f8f8]"><div className="flex justify-end gap-4 p-4"><button className="underline" onClick={() => setAttempt(n => n + 1)}>Refresh</button><button className="underline" onClick={() => void supabase!.auth.signOut()}>Sign out</button></div><ManagementConsole /></div>;
  return <div className="min-h-screen bg-[#f4f8f8] p-6 flex items-center justify-center"><div className="bg-white p-8 rounded-2xl border max-w-lg w-full space-y-4">
    <h1 className="text-2xl font-bold">Jiya Opticals</h1>
    {error && <div role="alert" className="text-red-700">{error}</div>}
    {!teams && !error && <p>Opening your store…</p>}
    {selected && !error && <p>Loading store…</p>}
    {noAccess && who.ready && (who.intent === 'org' ? <OrgSetup email={who.email} onDone={onApproved} /> : <JoinShop onApproved={onApproved} byCode={who.intent === 'join'} />)}
    <button className="underline mr-4" onClick={()=>setAttempt(n=>n+1)}>Refresh</button>
    <button className="underline" onClick={()=>void supabase!.auth.signOut()}>Sign out</button>
  </div></div>;
}

// A single conditional write keeps invoice, stock and balances together.
// Concurrent sessions cannot silently overwrite each other's workspace.
export function useCloudSave(ownerId: string | undefined, initialVersion: number, snapshot: Snapshot, onRemote?: (data: Snapshot, user: WorkspaceAccess['user']) => void) {
  const applyRemote = useRef(onRemote);
  applyRemote.current = onRemote;
  // Turning a large store into text takes real time, so do it only when one of its lists actually changed.
  const memo = useRef<{ values: unknown[]; text: string } | undefined>(undefined);
  const values = Object.values(snapshot);
  if (!memo.current || memo.current.values.length !== values.length || values.some((v, i) => v !== memo.current!.values[i])) memo.current = { values, text: JSON.stringify(snapshot) };
  const serialized = memo.current.text;
  const version = useRef(initialVersion);
  const saved = useRef(initialVersion ? serialized : '');
  const latest = useRef(serialized);
  latest.current = serialized;
  const running = useRef(false);
  const [status, setStatus] = useState(ownerId ? 'Saved to Supabase' : 'Local storage');
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const conflict = useRef(false);
  const failed = useRef(false);
  const [locked, setLocked] = useState(false);
  // When this screen last matched the server (a save or a check that found nothing new).
  const [syncedAt, setSyncedAt] = useState<Date | null>(null);
  const refreshRef = useRef<(() => Promise<'applied' | 'same' | 'skipped' | 'conflict'>) | undefined>(undefined);
  useEffect(() => {
    if (!ownerId) return;
    let active = true;
    let checking = false;
    const refresh = async (): Promise<'applied' | 'same' | 'skipped' | 'conflict'> => {
      if (running.current || locked || checking) return 'skipped';
      checking = true;
      try {
        const checkedVersion = version.current;
        const { data, error } = await supabase!.rpc('optical_team_load', { team_owner: ownerId });
        if (!active || running.current || version.current !== checkedVersion) return 'skipped';
        if (data && data.version !== checkedVersion && latest.current === saved.current && applyRemote.current) {
          const normalized = JSON.parse(latest.current);
          for (const key of Object.keys(normalized)) normalized[key] = data.data[key] ?? (Array.isArray(normalized[key]) ? [] : normalized[key]);
          const next = JSON.stringify(normalized);
          version.current = data.version; saved.current = next; latest.current = next;
          applyRemote.current(normalized, data.user); setStatus('Saved to Supabase'); setSyncedAt(new Date());
          return 'applied';
        } else if (error?.code === '42501' || error?.code === 'PT409' || (data && data.version !== checkedVersion)) {
          conflict.current = true; failed.current = true; setLocked(true);
          setStatus('Reload required');
          setError(error ? 'Your store access has changed. Reload to continue.' : 'The store or shop assignments changed in another session. Download any unsaved data, then reload.');
          return 'conflict';
        }
        if (data && !error) { setSyncedAt(new Date()); return 'same'; }
        return 'skipped';
      } catch {
        // A temporary offline state must not discard local edits or revoke access.
        return 'skipped';
      } finally { checking = false; }
    };
    refreshRef.current = refresh;
    const onVisible = () => { if (document.visibilityState === 'visible') void refresh(); };
    // The whole store is fetched each time, so: not too often, and not for a tab nobody is looking at.
    const timer = window.setInterval(() => (document.visibilityState === 'hidden' ? undefined : refresh()), 30000);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      active = false; window.clearInterval(timer);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [ownerId, locked]);
  useEffect(() => {
    if (!ownerId) return;
    const warn = (event: BeforeUnloadEvent) => {
      if (latest.current !== saved.current) { event.preventDefault(); event.returnValue = ''; }
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [ownerId]);
  useEffect(() => {
    if (!ownerId) return;
    let disposed = false;
    const timer = window.setInterval(async () => {
      if (running.current || failed.current || conflict.current || saved.current === latest.current) return;
      running.current = true; setStatus('Saving…'); setError('');
      try {
        do {
          const payload = latest.current;
          const { data, error } = await supabase!.rpc('optical_team_save', {team_owner:ownerId, expected_version:version.current, payload:JSON.parse(payload)});
          if (error || !data) {
            if (!data && !error || error?.code === '40001' || error?.code === 'PT409' || error?.code === '42501') conflict.current = true;
            if (conflict.current) setLocked(true);
            throw new Error(conflict.current ? 'Another session changed this store. Download your unsaved data, then reload before editing again.' : error!.message);
          }
          version.current = data; saved.current = payload; setSyncedAt(new Date());
        } while (latest.current !== saved.current && !disposed);
        if (!disposed) setStatus('Saved to Supabase');
      } catch (e) {
        failed.current = true;
        if (!disposed) { setError(cloudErrorMessage(e)); setStatus('Not saved'); }
      } finally { running.current = false; }
    }, 350);
    return () => { disposed = true; window.clearInterval(timer); };
  }, [ownerId, retry]);
  const sleep = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));
  // Press "Refresh": let any pending save finish first, then fetch the latest data from the server.
  const refreshNow = async (): Promise<'applied' | 'same' | 'skipped' | 'conflict'> => {
    for (let i = 0; i < 30 && (running.current || latest.current !== saved.current) && !failed.current && !conflict.current; i++) await sleep(200);
    return (await refreshRef.current?.()) ?? 'skipped';
  };
  // After a change: true once it has been saved to the server, false if it failed or is still waiting after ~10 s.
  const flush = async (): Promise<boolean> => {
    await sleep(800);
    for (let i = 0; i < 48; i++) {
      if (failed.current || conflict.current) return false;
      if (!running.current && latest.current === saved.current) return true;
      await sleep(200);
    }
    return false;
  };
  const download = () => {
    const url = URL.createObjectURL(new Blob([latest.current], { type: 'application/json' }));
    const link = document.createElement('a'); link.href = url; link.download = 'jiya-opticals-backup.json'; link.click(); URL.revokeObjectURL(url);
  };
  return { locked, syncedAt, refreshNow, flush, status: saved.current !== serialized && !error ? 'Saving…' : status, error, retry: () => { failed.current = false; setRetry(n => n + 1); }, download, isDirty: () => latest.current !== saved.current };
}
