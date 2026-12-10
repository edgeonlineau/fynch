import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

describe('fynch command dispatcher', () => {
  let warnSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    window.dataLayer = [];
    vi.resetModules();
    warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    warnSpy.mockRestore();
  });

  async function loadDispatch() {
    return (await import('../../src/api/command')).dispatch;
  }

  it('routes track to an event push', async () => {
    const dispatch = await loadDispatch();
    dispatch('track', ['form_lead', { form_name: 'Quote request' }]);

    const events = window.dataLayer.filter((e) => e.event === 'fynch.form_lead');
    expect(events).toHaveLength(1);
    expect(events[0].fynch?.form_name).toBe('Quote request');
  });

  it.each([['config'], ['form_lead'], ['TRACK'], [undefined]])(
    'pushes nothing and warns for unknown command %j',
    async (command) => {
      const dispatch = await loadDispatch();
      dispatch(command, ['form_lead']);

      expect(window.dataLayer).toHaveLength(0);
      expect(warnSpy).toHaveBeenCalledTimes(1);
      expect(warnSpy.mock.calls[0][0]).toMatch(/^\[fynch\] unknown command/);
    },
  );

  it('exposes the same behaviour through the public fynch function', async () => {
    const { fynch } = await import('../../src/api/command');
    fynch('track', 'start_chat', { provider: 'intercom' });

    expect(window.dataLayer.filter((e) => e.event === 'fynch.start_chat')).toHaveLength(1);
  });
});
