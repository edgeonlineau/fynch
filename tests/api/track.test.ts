import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { FYNCH_EVENT_ACTIONS } from '../../src/utilities/constants';

describe('track', () => {
  let warnSpy: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    window.dataLayer = [];
    vi.useFakeTimers();
    vi.resetModules();
    warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.useRealTimers();
    warnSpy.mockRestore();
  });

  async function loadTrack() {
    const mod = await import('../../src/api/track');
    return mod.track;
  }

  function fynchEvents() {
    return window.dataLayer.filter(
      (e) => typeof e.event === 'string' && e.event.startsWith('fynch.'),
    );
  }

  describe('action validation', () => {
    it.each(FYNCH_EVENT_ACTIONS)('accepts the %s action', async (action) => {
      const track = await loadTrack();
      track(action);

      expect(fynchEvents()).toHaveLength(1);
      expect(fynchEvents()[0].event).toBe(`fynch.${action}`);
      expect(fynchEvents()[0].fynch?.action).toBe(action);
      expect(warnSpy).not.toHaveBeenCalled();
    });

    it.each([['form-lead'], ['FORM_LEAD'], ['lead'], [''], [undefined], [42], [{}]])(
      'pushes nothing and warns for invalid action %j',
      async (action) => {
        const track = await loadTrack();
        track(action);

        expect(window.dataLayer).toHaveLength(0);
        expect(warnSpy).toHaveBeenCalledTimes(1);
        expect(warnSpy.mock.calls[0][0]).toMatch(/^\[fynch\] unknown action/);
      },
    );
  });

  describe('page context and roll-up', () => {
    it('adds page context and derives context like a detected event', async () => {
      const track = await loadTrack();
      track('form_lead', { form_name: 'Quote request', lead_id: 'L-42' });

      expect(fynchEvents()[0].fynch).toMatchObject({
        action: 'form_lead',
        provider: 'manual',
        form_name: 'Quote request',
        lead_id: 'L-42',
        context: 'manual | Quote request',
        page_url: window.location.href,
        page_path: window.location.pathname,
      });
    });

    it('normalises a click_to_call context to digits', async () => {
      const track = await loadTrack();
      track('click_to_call', { link_url: 'tel:+61-448-985-111' });

      expect(fynchEvents()[0].fynch).toMatchObject({
        link_url: '+61-448-985-111',
        context: '61448985111',
      });
    });
  });

  describe('params', () => {
    it('drops unknown keys and warns once naming them', async () => {
      const track = await loadTrack();
      track('form_lead', { formName: 'typo', extra: 1, form_id: 'f1' });

      const fynch = fynchEvents()[0].fynch;
      expect(fynch).not.toHaveProperty('formName');
      expect(fynch).not.toHaveProperty('extra');
      expect(fynch?.form_id).toBe('f1');
      expect(warnSpy).toHaveBeenCalledTimes(1);
      expect(warnSpy.mock.calls[0][0]).toContain('formName, extra');
    });

    it('cannot override the action through params', async () => {
      const track = await loadTrack();
      track('form_lead', { action: 'click_to_call' });

      expect(fynchEvents()[0].event).toBe('fynch.form_lead');
      expect(fynchEvents()[0].fynch?.action).toBe('form_lead');
      expect(warnSpy.mock.calls[0][0]).toContain('action');
    });

    it('omits absent and empty-string fields rather than pushing them', async () => {
      const track = await loadTrack();
      track('form_lead', { form_name: '' });

      const fynch = fynchEvents()[0].fynch;
      expect(fynch).not.toHaveProperty('form_name');
      expect(fynch).not.toHaveProperty('lead_id');
      expect(fynch).not.toHaveProperty('percent_scrolled');
    });

    it('stringifies finite numbers but drops objects, booleans and NaN', async () => {
      const track = await loadTrack();
      track('form_lead', { lead_id: 123, form_id: { id: 1 }, form_name: true, file_name: NaN });

      const fynch = fynchEvents()[0].fynch;
      expect(fynch?.lead_id).toBe('123');
      expect(fynch).not.toHaveProperty('form_id');
      expect(fynch).not.toHaveProperty('form_name');
      expect(fynch).not.toHaveProperty('file_name');
    });

    it.each([null, 'oops', 42, ['form_name']])(
      'treats a non-object params argument (%j) as no params',
      async (params) => {
        const track = await loadTrack();
        track('form_lead', params);

        expect(fynchEvents()[0].fynch?.provider).toBe('manual');
      },
    );

    it('keeps percent_scrolled as a number and drops non-numbers', async () => {
      const track = await loadTrack();
      track('scroll_milestone', { percent_scrolled: 75 });
      track('scroll_milestone', { percent_scrolled: '50' });

      expect(fynchEvents()[0].fynch?.percent_scrolled).toBe(75);
      expect(fynchEvents()[1].fynch).not.toHaveProperty('percent_scrolled');
    });

    it('strips the scheme and prefilled content from personal link_urls', async () => {
      const track = await loadTrack();
      track('click_to_email', { link_url: 'mailto:sydney@biz.com?subject=Hi&body=private' });

      expect(fynchEvents()[0].fynch?.link_url).toBe('sydney@biz.com');
    });

    it('drops a link_url that is empty once its query is stripped', async () => {
      const track = await loadTrack();
      track('click_to_email', { link_url: 'mailto:?body=private' });

      expect(fynchEvents()[0].fynch).not.toHaveProperty('link_url');
    });

    it('leaves ordinary link_urls untouched', async () => {
      const track = await loadTrack();
      track('outbound_click', { link_url: 'https://partner.com/a?b=1' });

      expect(fynchEvents()[0].fynch?.link_url).toBe('https://partner.com/a?b=1');
    });

    it('truncates link_text to the same length as detected clicks', async () => {
      const track = await loadTrack();
      track('call_to_action_click', { link_text: 'x'.repeat(150) });

      expect(fynchEvents()[0].fynch?.link_text).toHaveLength(100);
    });
  });

  describe('provider prefixing', () => {
    it.each([
      ['webflow', 'manual:webflow'],
      ['  webflow  ', 'manual:webflow'],
      ['manual:webflow', 'manual:webflow'],
      ['MANUAL:webflow', 'manual:webflow'],
      ['gravity-forms', 'manual:gravity-forms'],
      ['', 'manual'],
      ['   ', 'manual'],
      ['manual', 'manual'],
      ['manual:', 'manual'],
    ])('maps provider %j to %j', async (provider, expected) => {
      const track = await loadTrack();
      track('form_lead', { provider });

      expect(fynchEvents()[0].fynch?.provider).toBe(expected);
    });

    it('prefixes the provider on non-form actions too', async () => {
      const track = await loadTrack();
      track('start_chat', { provider: 'intercom' });

      expect(fynchEvents()[0].fynch).toMatchObject({
        provider: 'manual:intercom',
        context: 'manual:intercom',
      });
    });
  });

  describe('deduplication', () => {
    it('pushes a form_lead lead_id only once, even well outside the time window', async () => {
      const track = await loadTrack();
      track('form_lead', { lead_id: 'L-1' });
      vi.advanceTimersByTime(60_000);
      track('form_lead', { lead_id: 'L-1' });

      expect(fynchEvents()).toHaveLength(1);
    });

    it('suppresses an identical event fired in quick succession', async () => {
      const track = await loadTrack();
      track('click_to_call', { link_url: 'tel:+61448985111' });
      vi.advanceTimersByTime(100);
      track('click_to_call', { link_url: 'tel:+61448985111' });

      expect(fynchEvents()).toHaveLength(1);
    });
  });
});
