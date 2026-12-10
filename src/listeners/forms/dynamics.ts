import { sendFynchEvent } from '../../utilities/send-fynch-event';
import { FORM_LEAD, MAX_FORM_ID_LENGTH } from '../../utilities/constants';

// Dynamics 365 Customer Insights – Journeys (real-time marketing) script-hosted
// forms render inline into a `data-form-id` placeholder and dispatch DOM
// events that bubble to document. Microsoft's docs list the after-submit flag
// as `Success` in the property table but read `successful` in the sample, so
// both spellings are accepted. Iframe-hosted forms expose no events, and the
// legacy outbound-marketing module was removed in May 2026.
function isAcceptedSubmission(detail: unknown): boolean {
  if (typeof detail !== 'object' || detail === null) return false;
  const { successful, success } = detail as { successful?: unknown; success?: unknown };
  return successful === true || success === true;
}

function placeholderFormId(target: EventTarget | null): string | undefined {
  if (!(target instanceof Element)) return undefined;
  const formId = target.closest('[data-form-id]')?.getAttribute('data-form-id');
  if (!formId || formId.length > MAX_FORM_ID_LENGTH) return undefined;
  return formId;
}

export function register(): void {
  document.addEventListener('d365mkt-afterformsubmit', (event: Event) => {
    if (!(event instanceof CustomEvent) || !isAcceptedSubmission(event.detail)) return;
    // The detail payload carries the submitted field values (PII), so only
    // the form id is forwarded.
    sendFynchEvent(FORM_LEAD, {
      provider: 'dynamics',
      form_id: placeholderFormId(event.target),
    });
  });
}
