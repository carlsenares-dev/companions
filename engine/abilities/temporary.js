// Undo just the value this move installed, even when a later move uses the same field.
import { clockNow, later } from '../clock.js';

export function temporary(object, field, value, back = null) {
  object[field] = value;
  return () => { if (object[field] === value) object[field] = back; };
}

// A change that lasts across waits (even across legs of a trip). Subscribe to the
// same cancellations as nextFrame, and stop listening once the change has ended.
export function onCut(g, undo) {
  const needs = g.needs || [g];
  const forget = () => { for (const run of needs) run.waiting?.delete(end); };
  const end = () => { forget(); undo(); };
  for (const run of needs) run.waiting?.add(end);
  return forget;
}

// Lag can get stuck twice before the first pause expires.
const pauses = new WeakMap();
export function noBlink(g, ms) {
  const me = g.me;
  pauses.get(me)?.();
  const undo = temporary(me, 'nextBlink', clockNow() + ms, me.nextBlink);
  const end = () => { pauses.delete(me); undo(); };
  const forget = onCut(g, end);
  const reset = () => { forget(); end(); };
  pauses.set(me, reset);
  later(() => {
    if (pauses.get(me) === reset) { pauses.delete(me); forget(); }
  }, ms);
}

// A nap spans falling asleep, sleeping and waking. acts.sleep releases napGear at the end.
export function napTint(me, tint) { me.napGear = temporary(me, 'tint', tint); }
export function napSwap(me, swap) { me.napGear = temporary(me.pose, 'swap', swap); }
export function endDrawing(me) { me.napGear?.(); }
