import { dispatch, fynch } from './command';

// What the page's stub snippet leaves on window.fynch before the library
// loads: a callable that records each call's `arguments` in `q`.
type FynchGlobal = typeof fynch & { q?: unknown };

declare global {
  interface Window {
    fynch?: FynchGlobal;
  }
}

// The stub queues `arguments` objects, which aren't arrays; plain arrays are
// accepted too. Anything else isn't a call and is skipped.
function toCallArgs(entry: unknown): unknown[] | undefined {
  if (Array.isArray(entry)) return entry;
  if (typeof entry === 'object' && entry !== null && 'length' in entry) {
    return Array.from(entry as ArrayLike<unknown>);
  }
  return undefined;
}

/**
 * Expose the public API as window.fynch and replay any calls the stub queued
 * before fynch loaded. Replayed events carry page context and timestamp from
 * replay time, not from when they were queued.
 */
export function installGlobalApi(): void {
  const queue = window.fynch?.q;
  window.fynch = fynch;
  if (!Array.isArray(queue)) return;

  for (const entry of queue) {
    const args = toCallArgs(entry);
    if (!args) continue;
    const [command, ...rest] = args;
    dispatch(command, rest);
  }
}
