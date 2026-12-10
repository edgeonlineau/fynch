import type { FynchEventAction } from '../utilities/constants';
import { track, type TrackParams } from './track';
import { warn } from './warn';

/**
 * Run a command from the global API. The command is its own first argument
 * (gtag-style) so non-event commands such as `config` can be added later
 * without colliding with action names.
 */
export function dispatch(command: unknown, args: readonly unknown[]): void {
  if (command === 'track') {
    track(args[0], args[1]);
    return;
  }
  warn(`unknown command '${String(command)}'; expected 'track'`);
}

export function fynch(command: 'track', action: FynchEventAction, params?: TrackParams): void;
export function fynch(command: unknown, ...args: unknown[]): void {
  dispatch(command, args);
}
