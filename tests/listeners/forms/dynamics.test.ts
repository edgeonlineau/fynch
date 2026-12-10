import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

const FORM_ID = '6f1c2b0e-3d4a-4e8f-9b1a-2c3d4e5f6a7b';

function dynamicsLeads(): DataLayerEvent[] {
  return window.dataLayer.filter(
    (event) => event.event === 'fynch.form_lead' && event.fynch?.provider === 'dynamics',
  );
}

function renderPlaceholder(formId: string | null = FORM_ID): HTMLFormElement {
  const placeholder = document.createElement('div');
  if (formId !== null) placeholder.setAttribute('data-form-id', formId);
  const form = document.createElement('form');
  placeholder.appendChild(form);
  document.body.appendChild(placeholder);
  return form;
}

function afterSubmit(target: EventTarget, detail: unknown): void {
  target.dispatchEvent(new CustomEvent('d365mkt-afterformsubmit', { detail, bubbles: true }));
}

describe('Microsoft Dynamics 365 (Customer Insights – Journeys) form listener', () => {
  let documentListener: EventListenerOrEventListenerObject | undefined;

  beforeEach(async () => {
    vi.useFakeTimers();
    vi.resetModules();
    window.dataLayer = [];
    document.body.innerHTML = '';
    const spy = vi.spyOn(document, 'addEventListener');
    // Import after resetModules to isolate shared dedup state.
    const { register } = await import('../../../src/listeners/forms/dynamics');
    register();
    documentListener = spy.mock.calls.find(([type]) => type === 'd365mkt-afterformsubmit')?.[1];
  });

  afterEach(() => {
    if (documentListener) {
      document.removeEventListener('d365mkt-afterformsubmit', documentListener);
    }
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('emits a lead with the placeholder form id when the server accepts the submission', () => {
    afterSubmit(renderPlaceholder(), { successful: true, payload: { email: 'a@b.co' } });

    expect(dynamicsLeads()).toEqual([
      {
        event: 'fynch.form_lead',
        fynch: expect.objectContaining({
          action: 'form_lead',
          provider: 'dynamics',
          form_id: FORM_ID,
        }),
      },
    ]);
  });

  it('accepts the documented `success` property as well as `successful`', () => {
    afterSubmit(renderPlaceholder(), { success: true });
    expect(dynamicsLeads()).toHaveLength(1);
  });

  it('never forwards the submitted payload into the dataLayer', () => {
    afterSubmit(renderPlaceholder(), { successful: true, payload: { email: 'a@b.co' } });
    expect(JSON.stringify(dynamicsLeads())).not.toContain('a@b.co');
  });

  it('omits form_id when the event is dispatched outside a placeholder', () => {
    afterSubmit(document, { successful: true });

    const [lead] = dynamicsLeads();
    expect(lead?.fynch).toEqual(expect.objectContaining({ provider: 'dynamics' }));
    expect(lead?.fynch).not.toHaveProperty('form_id');
  });

  it('omits an oversized form_id rather than pushing it into the dataLayer', () => {
    afterSubmit(renderPlaceholder('x'.repeat(257)), { successful: true });

    const [lead] = dynamicsLeads();
    expect(lead?.fynch).not.toHaveProperty('form_id');
  });

  it.each([
    undefined,
    null,
    true,
    'successful',
    {},
    { successful: false },
    { success: false },
    { successful: 'true' },
    { successful: 1 },
  ])('ignores a rejected or malformed detail %j', (detail) => {
    afterSubmit(renderPlaceholder(), detail);
    expect(dynamicsLeads()).toEqual([]);

    afterSubmit(renderPlaceholder(), { successful: true });
    expect(dynamicsLeads()).toHaveLength(1);
  });

  it('ignores the cancelable pre-submit event', () => {
    renderPlaceholder().dispatchEvent(
      new CustomEvent('d365mkt-formsubmit', { detail: { payload: {} }, bubbles: true }),
    );
    expect(dynamicsLeads()).toEqual([]);
  });
});
