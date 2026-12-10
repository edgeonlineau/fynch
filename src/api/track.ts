import { normalisePersonalLinkUrl } from '../listeners/clicks/link-privacy';
import {
  FYNCH_EVENT_ACTIONS,
  MAX_LINK_TEXT_LENGTH,
  type FynchEventAction,
} from '../utilities/constants';
import { nonEmptyString, sendFynchEvent, type EventParams } from '../utilities/send-fynch-event';
import { warn } from './warn';

export type TrackParams = EventParams;

const MANUAL_PROVIDER = 'manual';
const MANUAL_PREFIX = `${MANUAL_PROVIDER}:`;

const STRING_PARAM_KEYS = [
  'provider',
  'form_id',
  'form_name',
  'lead_id',
  'link_url',
  'link_text',
  'link_id',
  'link_classes',
  'link_domain',
  'file_name',
  'file_extension',
] as const;

const ALLOWED_PARAM_KEYS: readonly string[] = [...STRING_PARAM_KEYS, 'percent_scrolled'];

type StringParamKey = (typeof STRING_PARAM_KEYS)[number];

function isFynchEventAction(value: unknown): value is FynchEventAction {
  return (FYNCH_EVENT_ACTIONS as readonly unknown[]).includes(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

// Only scalars become param strings: an object or boolean here is a caller
// mistake, and '[object Object]' or 'true' in a report is worse than nothing.
function scalarString(value: unknown): string | undefined {
  if (typeof value === 'string') return value || undefined;
  if (typeof value === 'number' && Number.isFinite(value)) return String(value);
  return undefined;
}

// Caller-supplied providers are namespaced under `manual:` so a manual event can
// never pose as an auto-detected platform (e.g. `gravity-forms`) in reporting.
// An already-prefixed value is accepted rather than double-prefixed.
function manualProvider(provider: string | undefined): string {
  const raw = (provider ?? '').trim();
  const name = raw.toLowerCase().startsWith(MANUAL_PREFIX)
    ? raw.slice(MANUAL_PREFIX.length).trim()
    : raw;
  if (!name || name.toLowerCase() === MANUAL_PROVIDER) return MANUAL_PROVIDER;
  return `${MANUAL_PREFIX}${name}`;
}

function sanitiseParams(params: unknown): EventParams {
  const raw = isRecord(params) ? params : {};

  const unknownKeys = Object.keys(raw).filter((key) => !ALLOWED_PARAM_KEYS.includes(key));
  if (unknownKeys.length) warn(`ignored unknown params: ${unknownKeys.join(', ')}`);

  const strings = Object.fromEntries(
    STRING_PARAM_KEYS.map((key) => [key, scalarString(raw[key])]),
  ) as Partial<Record<StringParamKey, string>>;
  const percent = raw.percent_scrolled;

  // link_url and link_text get the same treatment as detected clicks, so a
  // manual mailto:/sms: can't carry prefilled visitor content into the dataLayer.
  return {
    ...strings,
    provider: manualProvider(strings.provider),
    link_url: strings.link_url && nonEmptyString(normalisePersonalLinkUrl(strings.link_url)),
    link_text: strings.link_text?.slice(0, MAX_LINK_TEXT_LENGTH),
    percent_scrolled: typeof percent === 'number' && Number.isFinite(percent) ? percent : undefined,
  };
}

/**
 * Report an event fynch can't detect on its own (custom forms, AJAX flows,
 * app-driven chats or bookings). Goes through sendFynchEvent, so it gets the
 * same page context, context roll-up and dedup as detected events. Arguments
 * are treated as untrusted: callers are arbitrary page scripts and replayed
 * stub calls, not typed platform payloads.
 */
export function track(action: unknown, params?: unknown): void {
  if (!isFynchEventAction(action)) {
    warn(`unknown action '${String(action)}'; expected one of: ${FYNCH_EVENT_ACTIONS.join(', ')}`);
    return;
  }
  sendFynchEvent(action, sanitiseParams(params));
}
