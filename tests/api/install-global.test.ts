import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

type StubFn = ((...args: unknown[]) => void) & { q?: unknown };

describe('installGlobalApi', () => {
  let warnSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    window.dataLayer = [];
    delete window.fynch;
    vi.resetModules();
    warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    warnSpy.mockRestore();
  });

  async function loadInstall() {
    return (await import('../../src/api/install-global')).installGlobalApi;
  }

  function callGlobal(...args: unknown[]) {
    (window.fynch as unknown as StubFn)(...args);
  }

  function leadNames() {
    return window.dataLayer
      .filter((e) => e.event === 'fynch.form_lead')
      .map((e) => e.fynch?.form_name);
  }

  // Mirrors the README snippet: queues each call's `arguments` object.
  function installStub() {
    if (window.fynch) return;
    const stub: StubFn = function () {
      // eslint-disable-next-line prefer-rest-params
      ((stub.q = stub.q || []) as unknown[]).push(arguments);
    };
    window.fynch = stub as unknown as typeof window.fynch;
  }

  it('exposes window.fynch when there is no stub', async () => {
    (await loadInstall())();

    callGlobal('track', 'form_lead', { form_name: 'Direct' });
    expect(leadNames()).toEqual(['Direct']);
  });

  it('replays calls queued by the stub, in order', async () => {
    installStub();
    callGlobal('track', 'form_lead', { form_name: 'First' });
    callGlobal('track', 'form_lead', { form_name: 'Second' });
    expect(window.dataLayer).toHaveLength(0);

    (await loadInstall())();

    expect(leadNames()).toEqual(['First', 'Second']);
  });

  it('replaces the stub so later calls push immediately', async () => {
    installStub();
    (await loadInstall())();

    expect(window.fynch).not.toHaveProperty('q');
    callGlobal('track', 'form_lead', { form_name: 'After load' });
    expect(leadNames()).toEqual(['After load']);
  });

  it('leaves the real API in place when the stub snippet runs after fynch loads', async () => {
    (await loadInstall())();
    installStub();

    callGlobal('track', 'form_lead', { form_name: 'Late stub' });
    expect(leadNames()).toEqual(['Late stub']);
  });

  it('accepts plain arrays in the queue as well as arguments objects', async () => {
    const stub: StubFn = () => {};
    stub.q = [['track', 'form_lead', { form_name: 'Array' }]];
    window.fynch = stub as unknown as typeof window.fynch;

    (await loadInstall())();
    expect(leadNames()).toEqual(['Array']);
  });

  it.each([
    ['a non-list entry', 'track'],
    ['a null entry', null],
    ['an unknown command', ['config', { id: 'x' }]],
    ['an unknown action', ['track', 'lead']],
  ])('skips %s in the queue without breaking the rest', async (_label, bad) => {
    const stub: StubFn = () => {};
    stub.q = [bad, ['track', 'form_lead', { form_name: 'Good' }]];
    window.fynch = stub as unknown as typeof window.fynch;

    (await loadInstall())();
    expect(leadNames()).toEqual(['Good']);
  });

  it('ignores a pre-existing window.fynch whose q is not a list', async () => {
    const stub: StubFn = () => {};
    stub.q = 'nope';
    window.fynch = stub as unknown as typeof window.fynch;

    const installGlobalApi = await loadInstall();
    expect(() => installGlobalApi()).not.toThrow();
    expect(window.fynch).not.toBe(stub);
    expect(typeof window.fynch).toBe('function');
  });
});
