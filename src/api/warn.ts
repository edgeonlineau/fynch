// The public API is the one place fynch logs. Listeners stay silent because a
// third-party platform misbehaving isn't actionable by the site; a typo'd
// command or action is the site's own code, and would otherwise vanish.
export function warn(message: string): void {
  console.warn(`[fynch] ${message}`);
}
