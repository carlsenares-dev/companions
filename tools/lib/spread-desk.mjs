// A screen for the tests of how they spread over it (engine/spread.js): two windows, a line of a page and an icon, and everybody
// in even distances on the bottom edge.
import assert from 'node:assert/strict';
import { live } from './live.mjs';
import { baseOf } from '../../engine/companion.js';

export const WINDOWS = [{ id: 'a', ownerId: 'a', kind: 'edge', x1: 60, x2: 760, y: 250 }, { id: 'b', ownerId: 'b', kind: 'edge', x1: 820, x2: 1450, y: 190 }];
export const LINES = [{ id: 'line', kind: 'edge', x1: 120, x2: 520, y: 560 }, { id: 'icon', kind: 'edge', x1: 1180, x2: 1260, y: 600 }];
export const FOUR = ['bit', 'ares', 'clawd', 'chrome'];

export async function desk(t, who = FOUR, { mode = 'ambient', ...more } = {}) {
  const w = await live(who, { alive: true, size: 3, seed: 'spread', options: { mode }, surfaces: [...WINDOWS, ...LINES], ...more }), people = who.map(id => w.me(id));
  t.after(async () => { await w.close(); assert.deepEqual(w.errors, []); });
  await w.until(() => people.every(me => me.anchor && !me.moving));
  who.forEach((id, i) => w.place(id, 'floor', 1600 * (i + 0.5) / who.length));
  await w.frame(50);
  // For so many minutes, with somebody at the computer.
  const minutes = async (n, each = () => {}) => {
    let sent = 0;
    for (const end = w.now + n * 60000; w.now < end;) { await w.frame(100); if (w.now >= sent) { sent = w.now + 15000; w.send({ type: 'activity' }); } each(); }
  };
  return { w, people, minutes };
}
export const on = me => me.anchor && baseOf(me.anchor).id;
