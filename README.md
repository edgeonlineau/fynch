# Fynch

Fynch is a zero-config, browser-side event-tracking library. You drop a single script
(`fynch.js`) onto a page and it automatically detects meaningful user interactions —
link clicks, form submissions, scroll depth, chat starts, and bookings — then pushes a
normalised event onto the Google Tag Manager `dataLayer`. There is no API to call: the
script attaches its listeners on load and emits events as they happen.

Every event is published on `window.dataLayer` under an event name of `fynch.<action>`
(e.g. `fynch.form_lead`), ready to be picked up by a Google Tag Manager trigger.

---

## Installation

There are two ways to load Fynch. If you manage the site through Google Tag Manager, the
GTM custom template is the quickest path. If you'd rather embed the script yourself — or
you want Subresource Integrity — use the direct embed instead.

### Google Tag Manager custom template (recommended)

A GTM **Custom Tag Template** lives in its own repo,
[edgeonlineau/fynch-gtm-template](https://github.com/edgeonlineau/fynch-gtm-template)
(vendored here as the `gtm-template/` submodule) and is on the Community Template Gallery.
Add it once, drop in a **Fynch Event Tracking** tag, and fire it on
_Initialization - All Pages_ — there's no snippet to paste and no code to maintain in the
container. It gives you a version dropdown (defaulting to the release bundled with the
template), a jsDelivr/unpkg switch, and GTM-enforced host permissions, and it works even in
containers where Custom HTML tags are disabled. See the
[template repo](https://github.com/edgeonlineau/fynch-gtm-template#readme) for install and
usage, and [docs/ga4-setup.md](docs/ga4-setup.md) for a complete GA4 wiring.

The one thing it can't do is attach a Subresource Integrity hash — GTM's sandboxed
loader has no way to set one. If SRI matters to you, use the direct embed below.

### Direct script embed (alternative)

Fynch is published to npm, so you can load it straight from a CDN — no build or hosting
required. This embed pins an exact version, uses `defer` so the script never blocks HTML
parsing, and carries a Subresource Integrity hash so a compromised CDN response can't
execute:

```html
<!-- jsDelivr, pinned + deferred + SRI -->
<script
  defer
  src="https://cdn.jsdelivr.net/npm/@edgeonline/fynch@0.3.0/dist/fynch.js"
  integrity="sha384-vVtPv/Zvx3AnjrXoWRgwI3rKdHJ776i5WM+08MKTxBsmNO2VrRUfYg7YB3aWVAdn"
  crossorigin="anonymous"
></script>

<!-- unpkg works too (same file, same integrity hash) -->
<script
  defer
  src="https://unpkg.com/@edgeonline/fynch@0.3.0/dist/fynch.js"
  integrity="sha384-vVtPv/Zvx3AnjrXoWRgwI3rKdHJ776i5WM+08MKTxBsmNO2VrRUfYg7YB3aWVAdn"
  crossorigin="anonymous"
></script>
```

The script self-initialises on load. No configuration, options, or init call is required.

### Loading notes

- **Always use `defer` (or `async`).** Fynch only registers event listeners — it never
  renders anything — so there is no reason to let it block HTML parsing. A plain
  `<script src>` without `defer` is render-blocking and directly hurts FCP/LCP in
  PageSpeed Insights.
- **Load order doesn't matter.** Fynch re-checks for the platforms it integrates with
  (jQuery form plugins, Duda, chat and booking widgets) at `DOMContentLoaded`, at
  `window` load, and on a short poll afterwards, so it works whether it loads before
  or after those scripts.
- **Pin an exact version in production.** A floating URL such as
  `https://cdn.jsdelivr.net/npm/@edgeonline/fynch` always serves the latest release:
  behaviour can change underneath you, and it cannot be protected with an integrity
  hash. Treat unpinned URLs as development-only.
- **Generating the SRI hash for a new version:**

  ```bash
  curl -s https://cdn.jsdelivr.net/npm/@edgeonline/fynch@<version>/dist/fynch.js \
    | openssl dgst -sha384 -binary | openssl base64 -A
  ```

### Installing from npm

If you bundle your own assets instead of using a CDN:

```bash
npm install @edgeonline/fynch
```

```js
import '@edgeonline/fynch'; // side-effect import — attaches all listeners on load
```

Bundlers pick up the ESM build (`dist/fynch.mjs`) via the package `exports` map; the
IIFE build is only used for `<script>` tags.

### Building from source

The repo uses **npm**.

```bash
npm install
npm run build      # type-checks, then bundles to dist/fynch.js
```

The build produces two bundles (`es2015` target): `fynch.js`, an IIFE (global name
`FynchEventTracking`) for `<script>` tags, and `fynch.mjs`, an ES module for bundlers.

---

## The dataLayer event shape

Every event Fynch pushes has the same envelope: a top-level `event` name and a single
`fynch` object holding everything else.

```js
{
  event: 'fynch.click_to_call', // `fynch.` + the action below — your GTM trigger
  fynch: {
    action:  'click_to_call', // one of the 14 actions below
    context: '61298765432',   // the event's key value, rolled up (see below)
    // page context (always present):
    page_url:   'https://example.com/pricing?ref=x',
    page_title: 'Pricing — Example',
    page_path:  '/pricing',
    referrer:   'https://google.com/',
    timestamp:  '2026-06-18T03:21:09.482Z', // ISO 8601
    // ...plus event-specific params (see the tables below)
  },
}
```

**Everything except `event` lives under `fynch`.** Namespacing keeps Fynch's generic
keys (`action`, `page_title`, `link_url`, `provider`, …) from colliding with anything
else on the shared `dataLayer`, and read them in GTM with dot-notation Data Layer
Variables such as `fynch.action` or `fynch.link_url`. The `fynch` object always carries
`action`, a [`context` roll-up](#the-context-roll-up), the five page-context fields, and
then the per-event params listed in the tables below.

The `event` name always encodes the action as `fynch.<action>` (e.g. `fynch.form_lead`),
so each event is distinct in GTM's Preview / Tag Assistant view and can be matched by an
exact Custom Event trigger — see [Triggering in GTM](#triggering-in-gtm).

**Namespace reset.** GTM's data model recursively merges and retains pushed values
across events, so before each event Fynch first pushes `{ fynch: null }` to clear the
namespace. Without it, a previous event's params (say `link_url` from a click) would
linger and bleed into a later event when read as a variable. This mirrors GA4's
`ecommerce: null` reset. The reset carries no `event` key, so it never fires a trigger.

**Deduplication.** Identical events fired within **500ms** of each other are suppressed,
so rapid double-clicks or duplicate platform callbacks won't double-count. Form leads have
an additional dedup check to prevent the same submission being reported twice.

### Example

A click on `<a href="https://wa.me/15551234567">Chat on WhatsApp</a>` pushes:

```js
{
  event: 'fynch.click_to_message',
  fynch: {
    action: 'click_to_message',
    context: 'whatsapp | https://wa.me/15551234567',
    page_url: 'https://example.com/contact',
    page_title: 'Contact — Example',
    page_path: '/contact',
    referrer: '',
    timestamp: '2026-06-18T03:21:09.482Z',
    provider: 'whatsapp',
    link_url: 'https://wa.me/15551234567',
    link_text: 'Chat on WhatsApp',
  },
}
```

### The `context` roll-up

`fynch.context` is a single, always-present field holding the one most identifying value
for each event. It exists so a GA4 setup can surface every Fynch event through **one**
custom dimension — point a single Data Layer Variable at `fynch.context` and map it to
one event parameter, rather than registering a separate dimension per param (GA4 caps
event-scoped custom dimensions at 50). It pairs naturally with a Universal-Analytics-style
**Event Label**: map `fynch.context` to your Event Label parameter/dimension in the GTM
tag and you have a familiar single "what was this" column across every event.

The per-action value (composite values join with `|` and drop any absent part):

| action(s)                                                                    | `context`                                                                   |
| ---------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `click_to_email`, `click_to_call`, `click_to_text`                           | the address / number, normalised (phone → digits only, email → lower-cased) |
| `click_to_message`, `get_directions`, `view_in_app_store`, `add_to_calendar` | `provider \| link_url`                                                      |
| `outbound_click`                                                             | `link_domain \| link_text`                                                  |
| `call_to_action_click`                                                       | `link_text \| link_url`                                                     |
| `download_file`                                                              | `file_name`                                                                 |
| `form_lead`                                                                  | `provider \| form_name` (falls back to `form_id`, then `provider` alone)    |
| `start_chat`, `schedule_booking`                                             | `provider`                                                                  |
| `scroll_milestone`                                                           | `percent_scrolled`                                                          |

For `click_to_email`, `click_to_call`, and `click_to_text`, `context` is normalised so a
plain **Lookup Table** can map it: phone numbers are reduced to digits (`07 5598 2622`,
`(07) 5598-2622`, and `0755982622` all become `0755982622`) and emails are lower-cased and
trimmed. `link_url` keeps the original as-authored value for auditing — only `context` is
normalised.

> **⚠️ PII / GA4 policy.** Those `context` values are still a real phone number or email,
> and the `link_url` half of `click_to_message` still carries a number. Sending
> email/phone-shaped values to GA4 **violates Google's no-PII policy** — its automated
> detection flags them regardless of whose they are and can disable the property. **Do not
> map `fynch.context` straight into GA4 for these events.** Instead, in GTM point a
> **Lookup Table** variable at `fynch.context`, map each known value to a label, and set the
> **default value to blank** so unmapped numbers never reach GA4 — then map that variable
> (not raw `context`) to your GA4 tag:
>
> | Input (`fynch.context`) | Output       |
> | ----------------------- | ------------ |
> | `0755982622`            | `Main Phone` |
> | `1800123456`            | `Sales Line` |
> | _(default)_             | _(blank)_    |
>
> Because `context` is normalised, this is a standard Lookup Table — no RegEx Table needed.
> Note that national and international forms of the same number don't normalise together
> (`0755982622` vs `61755982622`), so add a row for each form a site uses. There is also a
> hard 100-character limit on GA4 parameter values, so long composites are truncated — the
> shorter, higher-value part is placed first for that reason.

For a complete, PII-safe GA4 wiring you can import — the event tag, the trigger, the
variables, and a gated variable that keeps raw contacts out of GA4 — see
[docs/ga4-setup.md](docs/ga4-setup.md) and its example container.

### Triggering in GTM

Because the event name carries the action, you have two ways to trigger, and they can
be mixed freely in one container:

- **One action → one tag.** Create a **Custom Event** trigger whose event name is the
  exact action, e.g. `fynch.form_lead`. No condition or Data Layer Variable needed. This
  is the simplest setup for wiring a specific action to a specific GA4 conversion or ad
  pixel.
- **All Fynch events → one tag.** Create a **Custom Event** trigger, tick **Use regex
  matching**, and set the event name to `^fynch\.`. Pair it with a Data Layer Variable
  reading `fynch.action` — for example, map a single GA4 event tag's name to
  `{{fynch.action}}` to forward every Fynch event with its action as the GA4 event name.

For event parameters, point each Data Layer Variable at the dot path under `fynch` (e.g.
`fynch.provider`, `fynch.link_url`) and map it to a GA4 event parameter in the tag.

---

## Events reference

There are 14 event actions, grouped into five categories below. Every param named in
these tables (including `action`) lives inside the `fynch` object — read it in GTM as
`fynch.<param>`. Page-context fields (listed above) are present on all of them and are
not repeated in the tables.

### Clicks

Fynch listens for clicks on anchor (`<a>`) elements and classifies them by scheme or
destination. **All click events also carry these params:** `link_url`, `link_text`
(trimmed, max 100 chars), `link_id`, `link_classes`.

| `action`               | Triggered when the user clicks…                                            | Additional params                           |
| ---------------------- | -------------------------------------------------------------------------- | ------------------------------------------- |
| `click_to_email`       | a `mailto:` link                                                           | —                                           |
| `click_to_call`        | a `tel:` or `callto:` link                                                 | —                                           |
| `click_to_text`        | an `sms:` link                                                             | —                                           |
| `click_to_message`     | a messaging link (WhatsApp, Messenger, Instagram)                          | `provider`                                  |
| `get_directions`       | a maps/directions link (Google Maps, Apple Maps, Waze, Google Business)    | `provider`                                  |
| `view_in_app_store`    | an app store link (Apple App Store, Google Play)                           | `provider`                                  |
| `add_to_calendar`      | an add-to-calendar link (Google, Outlook, AddToCalendar, AddEvent, `.ics`) | `provider`                                  |
| `download_file`        | a link to a downloadable file (by extension or `download` attribute)       | `file_name`, `file_extension`               |
| `outbound_click`       | a link to an external domain                                               | `link_domain`                               |
| `call_to_action_click` | an element marked with the `data-fynch-cta` attribute                      | `link_domain` (when the target is external) |

**Marking a CTA.** Add `data-fynch-cta` to any element you want tracked as a call to
action. Fynch resolves the clicked target up to the nearest tagged ancestor (and into a
nested anchor for the URL where applicable).

**Detection coverage:**

- **Downloadable extensions** (GA4 enhanced measurement's set, plus `.tar`, `.dmg`,
  `.apk`): `.pdf`, `.doc`, `.docx`, `.xls`, `.xlsx`, `.ppt`, `.pptx`, `.pps`, `.key`,
  `.txt`, `.rtf`, `.csv`, `.zip`, `.rar`, `.7z`, `.gz`, `.tar`, `.exe`, `.dmg`, `.pkg`,
  `.apk`, `.mp3`, `.wav`, `.wma`, `.mid`, `.midi`, `.avi`, `.mov`, `.mp4`, `.mpg`,
  `.mpeg`, `.wmv`. A link with a `download` attribute is always tracked as a download
  regardless of extension; a non-empty attribute value takes precedence for `file_name`.
- **Messaging hosts → `provider`:** `wa.me` / `api.whatsapp.com` / `web.whatsapp.com` →
  `whatsapp`, `m.me` → `messenger`, `ig.me` → `instagram` (plus the `whatsapp:` scheme)
- **App store hosts → `provider`:** `apps.apple.com` / `itunes.apple.com` → `apple`,
  `play.google.com` → `google`
- **Directions → `provider`:** Google Maps (`maps.google.*`, `google.*/maps`,
  `goo.gl/maps`) → `google`, Apple Maps (`maps.apple.com` and the `maps:` scheme) →
  `apple`, Waze → `waze`, `g.page` → `google-business`
- **Calendar hosts → `provider`:** `calendar.google.com` (on `/render` or `/event`) →
  `google`, `outlook.live.com` → `outlook`, `addtocalendar.com` → `addtocalendar`,
  `addevent.com` → `addevent`, any `.ics` link → `ics`

### Forms

A successful form submission emits a single action, `form_lead`, regardless of platform.

**Params:** `provider` (always), plus `form_id`, `form_name`, and `lead_id` where the
underlying platform exposes them.

| `action`    | Triggered when…                            | Params                                           |
| ----------- | ------------------------------------------ | ------------------------------------------------ |
| `form_lead` | a supported form is submitted successfully | `provider`, `form_id?`, `form_name?`, `lead_id?` |

**Supported form platforms** (`provider` value → platform):

| `provider`       | Platform           |
| ---------------- | ------------------ |
| `contact-form-7` | Contact Form 7     |
| `gravity-forms`  | Gravity Forms      |
| `hubspot-v3`     | HubSpot Forms (v3) |
| `hubspot-v4`     | HubSpot Forms (v4) |
| `ninja-forms`    | Ninja Forms        |
| `monday`         | Monday WorkForms   |
| `dynamics`       | Dynamics 365 Forms |
| `typeform`       | Typeform           |
| `squarespace`    | Squarespace Forms  |
| `zoho`           | Zoho Forms         |
| `duda`           | Duda               |
| `divi`           | Divi               |
| `elementor`      | Elementor Forms    |
| `fluent-forms`   | Fluent Forms       |
| `formidable`     | Formidable Forms   |
| `forminator`     | Forminator         |
| `wp-forms`       | WPForms            |
| `ws-form`        | WS Form            |

### Scroll

| `action`           | Triggered when…                         | Params             |
| ------------------ | --------------------------------------- | ------------------ |
| `scroll_milestone` | the user scrolls past a depth milestone | `percent_scrolled` |

`percent_scrolled` is one of `25`, `50`, `75`, or `90`. Each milestone fires at most once
per page load. If the user is already past a milestone by the time Fynch loads — a
deferred or late-injected script, or a reload that restores scroll position — those
milestones fire once on load (evaluated after `load`, against the settled page height).
Pages that fit the viewport can't be scrolled, so they emit no scroll milestones.

### Chats

Starting a conversation in a supported chat widget emits `start_chat`.

| `action`     | Triggered when…                  | Params                 |
| ------------ | -------------------------------- | ---------------------- |
| `start_chat` | a chat conversation is initiated | `provider`, `lead_id?` |

**Supported chat platforms:**

| `provider` | Platform          |
| ---------- | ----------------- |
| `beacon`   | Help Scout Beacon |
| `tawk`     | Tawk.to           |
| `podium`   | Podium            |
| `livechat` | LiveChat          |

### Bookings

Completing a reservation/booking in a supported widget emits `schedule_booking`.

| `action`           | Triggered when…        | Params                 |
| ------------------ | ---------------------- | ---------------------- |
| `schedule_booking` | a booking is confirmed | `provider`, `lead_id?` |

**Supported booking platforms:**

| `provider`   | Platform   |
| ------------ | ---------- |
| `calendly`   | Calendly   |
| `lineleader` | LineLeader |
| `nowbookit`  | NowBookit  |
| `opentable`  | OpenTable  |
| `sevenrooms` | SevenRooms |

---

## Manual events

For interactions fynch can't detect (a custom-built form, an AJAX flow, a chat or
booking opened from app code), report them yourself with a gtag-style call:

```js
fynch('track', 'form_lead', { form_name: 'Quote request', lead_id: submissionId });
fynch('track', 'click_to_call', { link_url: 'tel:+61298765432', link_text: 'Call Sydney' });
fynch('track', 'start_chat', { provider: 'intercom' });
```

The arguments are a **command**, an **action**, and optional **params**:

- **Command.** `track` is the only command today. The command comes first so others
  (e.g. `config`) can be added later without colliding with action names.
- **Action.** Required, and must be one of the 14 [actions](#events-reference). The
  event is pushed as `fynch.<action>`, so existing GTM triggers pick it up unchanged.
- **Params.** Any of the names in the [glossary](#parameter-glossary) (`provider`,
  `form_id`, `form_name`, `lead_id`, `link_url`, `link_text`, …). Strings and finite
  numbers are accepted; `percent_scrolled` must be a number.

Manual events go through the same pipeline as detected ones — page context, the
[`context` roll-up](#the-context-roll-up), and deduplication (pass a `lead_id` with
`form_lead` and that lead is only ever pushed once). Two extra rules apply:

- **`provider` is always namespaced**, so manual events stay distinguishable from
  detected ones: omitted it's `manual`, and `provider: 'intercom'` becomes
  `manual:intercom`. Filter on `fynch.provider` starting with `manual` to report them
  separately.
- **`link_url` gets the same privacy treatment as a detected click** —
  `mailto:`/`tel:`/`callto:`/`sms:` links are reduced to the bare address, dropping any
  prefilled subject or body.

A misspelt command or action, or an unknown param name, logs a `[fynch]` warning to the
console; an invalid call pushes nothing.

**Calling before fynch loads.** fynch usually loads async via GTM, so a page script can
run first. Paste this stub as early as possible in the page; it queues calls until fynch
loads, then replays them in order (with the page context and timestamp of when fynch
loaded):

```html
<script>
  window.fynch =
    window.fynch ||
    function () {
      (fynch.q = fynch.q || []).push(arguments);
    };
</script>
```

The stub is safe to include after fynch has loaded — it leaves the real function in
place.

**npm.** Bundler consumers can import it directly, with types for every action and
param:

```js
import { fynch } from '@edgeonline/fynch';
fynch('track', 'form_lead', { form_name: 'Quote request' });
```

---

## Parameter glossary

The **Variable** column is the exact Data Layer Variable path to use in GTM. `event` is
the only top-level key; every other value lives under the `fynch` namespace.

| Variable                 | Meaning                                                                                                                                                                                                                                                                                                            |
| ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `event`                  | The GTM event name (the only top-level key), always `fynch.<action>` (e.g. `fynch.form_lead`). Use as the GTM trigger — exact match for one action, or the regex `^fynch\.` for all.                                                                                                                               |
| `fynch.action`           | The action — one of the 14 below. Encodes the same value as the `event` name, exposed as a variable.                                                                                                                                                                                                               |
| `fynch.context`          | A single roll-up of the event's most identifying value, for mapping one GA4 dimension. See [The `context` roll-up](#the-context-roll-up) — including the PII caveat for contact actions.                                                                                                                           |
| `fynch.page_url`         | Full page URL (`window.location.href`) at the time of the event.                                                                                                                                                                                                                                                   |
| `fynch.page_title`       | Document title (`document.title`).                                                                                                                                                                                                                                                                                 |
| `fynch.page_path`        | URL path (`window.location.pathname`).                                                                                                                                                                                                                                                                             |
| `fynch.referrer`         | `document.referrer` (empty string if none).                                                                                                                                                                                                                                                                        |
| `fynch.timestamp`        | ISO 8601 timestamp of when the event fired.                                                                                                                                                                                                                                                                        |
| `fynch.provider`         | The detected platform/channel (e.g. `whatsapp`, `gravity-forms`, `calendly`).                                                                                                                                                                                                                                      |
| `fynch.form_id`          | Platform form identifier, when available.                                                                                                                                                                                                                                                                          |
| `fynch.form_name`        | Human-readable form name, when available.                                                                                                                                                                                                                                                                          |
| `fynch.lead_id`          | Submission / conversation / booking identifier, when the platform provides one.                                                                                                                                                                                                                                    |
| `fynch.link_url`         | The clicked link's `href`. For `mailto:`/`tel:`/`callto:`/`sms:` links only the address or number is sent (e.g. `+61298765432`, `sydney@biz.com`) — the scheme is dropped as redundant with the action, and any `?subject=`/`?body=` style parameters are stripped since prefilled content can carry visitor data. |
| `fynch.link_text`        | The link's visible text (trimmed, max 100 chars).                                                                                                                                                                                                                                                                  |
| `fynch.link_id`          | The link element's `id`.                                                                                                                                                                                                                                                                                           |
| `fynch.link_classes`     | The link element's class list.                                                                                                                                                                                                                                                                                     |
| `fynch.link_domain`      | Hostname of an external/outbound link.                                                                                                                                                                                                                                                                             |
| `fynch.file_name`        | Filename of a downloaded file (last URL path segment).                                                                                                                                                                                                                                                             |
| `fynch.file_extension`   | Extension of a downloaded file (without the leading dot).                                                                                                                                                                                                                                                          |
| `fynch.percent_scrolled` | Scroll-depth milestone reached: `25`, `50`, `75`, or `90`.                                                                                                                                                                                                                                                         |

> **Privacy note:** `page_url` includes the page's query string. If your URLs
> can carry sensitive parameters (password-reset tokens, OAuth callbacks,
> session identifiers), configure GTM to redact those parameters before
> forwarding events to third-party destinations.

---

## Development

The repo uses **npm**, Vite for bundling, and Vitest (with jsdom) for tests.

| Command                                   | Purpose                                       |
| ----------------------------------------- | --------------------------------------------- |
| `npm run dev`                             | Start the Vite dev server.                    |
| `npm run build`                           | Type-check, then build the `fynch.js` bundle. |
| `npm run typecheck`                       | Run `tsc --noEmit`.                           |
| `npm run lint` / `npm run lint:fix`       | Run ESLint (optionally autofix).              |
| `npm run format` / `npm run format:check` | Run Prettier (write / check).                 |
| `npm test`                                | Run the test suite once.                      |
| `npm run test:watch`                      | Run tests in watch mode.                      |
| `npm run test:coverage`                   | Run tests with coverage (80% threshold).      |
| `npm run check`                           | Prettier check + ESLint + tests (CI gate).    |
