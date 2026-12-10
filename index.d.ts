// Importing fynch attaches all listeners as a side effect and installs the
// window.fynch global. The named export is for reporting events fynch can't
// detect on its own.

export type FynchEventAction =
  | 'click_to_email'
  | 'click_to_call'
  | 'click_to_text'
  | 'outbound_click'
  | 'download_file'
  | 'call_to_action_click'
  | 'get_directions'
  | 'click_to_message'
  | 'view_in_app_store'
  | 'add_to_calendar'
  | 'form_lead'
  | 'scroll_milestone'
  | 'start_chat'
  | 'schedule_booking';

export interface TrackParams {
  /** Namespaced as `manual:<provider>`; defaults to `manual`. */
  readonly provider?: string;
  readonly form_id?: string;
  readonly form_name?: string;
  /** For form_lead, enables lifetime dedup: the same provider + lead_id is pushed once. */
  readonly lead_id?: string;
  /** mailto:/tel:/callto:/sms: are reduced to the bare address, as for detected clicks. */
  readonly link_url?: string;
  readonly link_text?: string;
  readonly link_id?: string;
  readonly link_classes?: string;
  readonly link_domain?: string;
  readonly file_name?: string;
  readonly file_extension?: string;
  readonly percent_scrolled?: number;
}

/** Push a `fynch.<action>` event for an interaction fynch didn't detect. */
export declare function fynch(
  command: 'track',
  action: FynchEventAction,
  params?: TrackParams,
): void;

declare global {
  interface Window {
    fynch?: typeof fynch;
  }
}
