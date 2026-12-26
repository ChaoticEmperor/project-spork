// ─────────────────────────────────────────────────────────────────────────────
// climb.js — "Auto" on its way back up. Going down is easy: the pictures come too late (main.js, tooSlow). Going up is a guess, because a phone that keeps up shows its
// screen's own rhythm whether it works hard or hardly at all. So it is only tried, carefully:
//   after a long good time (45 s without a slow picture), one step at a time, and only at a moment when nobody plays: not while he walks, grows, or a finger is down
//   if the step fails, the next try has to wait twice as long, up to 12 minutes
//   a step that failed twice in a place is never tried there again (remembered, until the Auto button is pressed anew)
// No clock and no page in here, so test/auto.mjs can play whole hours in a moment.
// ─────────────────────────────────────────────────────────────────────────────
export const FIRST = 45, MOST = 720, TWICE = 2;
export class Climb {
  constructor(drawer) { this.drawer = drawer; this.wait = FIRST; this.good = 0; this.climbed = false; try { this.failed = JSON.parse(drawer.get('places/look-failed')) ?? {}; } catch { this.failed = {}; } }
  /** did this level fail twice in this place? */
  never(place, level) { return (this.failed[place + ' ' + level] ?? 0) >= TWICE; }
  /** once per picture. dt: seconds, slow: average time of a picture in ms, next: the level one step up (or none) → true: now try it */
  tick(dt, slow, place, next, quiet) { if (slow > 23) this.good = 0; else if (slow < 20) this.good += dt; return !!next && quiet && this.good >= this.wait && !this.never(place, next); }
  up() { this.good = 0; this.climbed = true; }
  /** a level was too slow in this place. Counts as a failed try only if Auto had climbed: the first way down after opening the page teaches nothing about climbing */
  fell(place, level) { this.good = 0; if (!this.climbed) return; const k = place + ' ' + level; this.failed[k] = (this.failed[k] ?? 0) + 1; this.wait = Math.min(MOST, this.wait * 2); this.drawer.set('places/look-failed', JSON.stringify(this.failed)); }
  /** the button was pressed: all is forgotten */
  forget() { this.failed = {}; this.wait = FIRST; this.good = 0; this.climbed = false; this.drawer.set('places/look-failed', '{}'); }
}
