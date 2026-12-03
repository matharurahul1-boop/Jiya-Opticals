import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import ts from 'typescript';

// Runs useCloudSave with a tiny stand-in for React, so refresh, "Refresh now" and "wait for save" can be driven by hand.
function harness() {
  const refs: any[] = [], states: any[] = [], effects: (() => any)[] = [];
  const timers = new Map<number, () => Promise<void>>();
  let refIndex = 0, stateIndex = 0, mounted = false;
  const rpcs: string[] = [];
  const response: { value: any } = { value: undefined };
  const react = {
    useRef: (value: any) => refs[refIndex++] ?? (refs[refIndex - 1] = { current: value }),
    useState: (value: any) => {
      const i = stateIndex++;
      if (!mounted) states[i] = value;
      return [states[i], (next: any) => { states[i] = next; }];
    },
    useEffect: (fn: () => any) => { if (!mounted) effects.push(fn); },
  };
  const target = {
    setInterval: (fn: () => Promise<void>, ms: number) => { timers.set(ms, fn); return ms; },
    clearInterval: (ms: number) => timers.delete(ms),
    setTimeout: (fn: () => void) => setTimeout(fn, 0),
    addEventListener: () => undefined,
    removeEventListener: () => undefined,
    visibilityState: 'visible',
  };
  const exported: any = {};
  const source = ts.transpileModule(readFileSync('src/lib/workspace.tsx', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, esModuleInterop: true },
  }).outputText;
  vm.runInNewContext(source, {
    exports: exported, window: target, document: target,
    require: (name: string) => name === 'react' ? react : name === './supabase'
      ? { supabase: { rpc: async (fn: string) => { rpcs.push(fn); return response.value; } } } : {},
  });
  const applied: any[] = [];
  const render = (snapshot: any, owner: string | undefined = 'owner') => {
    refIndex = 0; stateIndex = 0;
    return exported.useCloudSave(owner, 1, snapshot, (data: any, user: any) => applied.push({ data, user }));
  };
  const mount = () => { effects.map((fn) => fn()); mounted = true; };
  return { render, mount, response, applied, timers, rpcs, states };
}

test('"Refresh now" fetches the server copy: applies it when it changed, and says so when nothing is new', async () => {
  const h = harness();
  let hook = h.render({ products: ['a', 'b'] });
  h.mount();
  assert.equal(hook.syncedAt, null, 'nothing has been checked yet');
  h.response.value = { data: { version: 1, data: { products: ['a', 'b'] }, user: { role: 'Shop Manager' } } };
  assert.equal(await hook.refreshNow(), 'same');
  hook = h.render({ products: ['a', 'b'] });
  assert.equal(Object.prototype.toString.call(hook.syncedAt), '[object Date]', 'the time of the last check is kept');
  assert.equal(h.applied.length, 0);
  // The admin deleted material "b": the next refresh brings the manager's screen in line.
  h.response.value = { data: { version: 2, data: { products: ['a'] }, user: { role: 'Shop Manager' } } };
  assert.equal(await hook.refreshNow(), 'applied');
  assert.deepEqual(h.applied[0].data.products, ['a']);
});

test('the screen is checked against the server every 15 seconds', async () => {
  const h = harness();
  h.render({ products: [] });
  h.mount();
  assert.ok(h.timers.has(15000), 'a refresh runs every 15 s');
  assert.ok(!h.timers.has(30000));
  h.response.value = { data: { version: 2, data: { products: ['x'] }, user: { role: 'Admin' } } };
  await h.timers.get(15000)!();
  assert.deepEqual(h.applied[0].data.products, ['x']);
});

test('waiting for a save answers true when everything is saved and false when a change is still waiting', async () => {
  const h = harness();
  let hook = h.render({ products: ['a'] });
  h.mount();
  assert.equal(await hook.flush(), true, 'nothing waiting');
  hook = h.render({ products: [] });
  assert.equal(await hook.flush(), false, 'a change that never reaches the server is reported, not hidden');
});
