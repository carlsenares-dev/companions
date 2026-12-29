// Checking his list: he takes it out and holds it up in both hands, and it unrolls, down past his
// belly to the ground and on along it, the roll bumping away from him. He reads down it ticking off
// names (little green ticks) and nodding along. With someone evil on screen he stops, looks over at
// it, crosses it off in red ("Naughty!") and lobs a lump of coal at its feet. Otherwise he checks it
// twice, to be sure, and is pleased. Then it rolls up again.
//
// naughtyOf() and onNaughty are for others who go along on his rounds (Krampus): the evil one his list
// would find, and listeners told (santa, evil) each time it finds one, just before the coal flies.

import { env, wait, animate, clamp, chance, hash, easeOut } from '../core.js';
import { cast, setShape, pulse, handPoint } from '../companion.js';
import { standHere } from '../acts.js';
import { baseOf } from '../travel.js';
import { props } from '../stage.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { whileHere } from './recipient.js';
import { tossCoal } from './coal.js';
import { EMPTY } from './weapons.js';

// The evil one on screen his list finds (the nearest), or null.
export function naughtyOf(me) {
  const evil = cast.filter(o => o !== me && o.evil && o.alpha > 0.5 && !o.atHome);
  return evil.length ? evil.reduce((a, b) => (Math.abs(a.x - me.x) < Math.abs(b.x - me.x) ? a : b)) : null;
}
// Told (santa, evil) whenever his list finds someone evil on screen.
export const onNaughty = new Set();

const PAPER = '#F6EED8', EDGE = '#DCCFAE', INK = '#8A8178', ROLLER = '#8E1018', KNOB = '#F2C230', TICK = '#2FA84F', CROSS = '#E02A2A';
const HOLD = -1.6;               // his hands brought in to hold it up before him (an arm's angle)
const ALONG = 22;                // how far it rolls on along the ground (his pixels), at most

// The list as a prop in front of him: its top roller at top(), unrolled `len` of his pixels (down
// to the ground at `ground`, then on along it `out`-wards), with ticks and crosses at rows of it.
function listProp(me, top, ground, out, room) {
  const L = { kind: 'list', owner: me, len: 0, ticks: [], crosses: [], alpha: 1 };
  L.drawFront = now => {
    const ctx = env.ctx, s = me.s, t = top(), down = Math.max(0, Math.floor((ground() - t.y) / s) - 1);
    const sq = (x, y, color) => { ctx.fillStyle = color; ctx.fillRect(Math.round(x), Math.round(y), s, s); };
    const x0 = t.x - 3.5 * s, n = Math.floor(L.len);
    // Down from the roller...
    for (let r = 1; r <= Math.min(n, down); r++) {
      const y = t.y + r * s;
      for (let c = 0; c < 7; c++) sq(x0 + c * s, y, c === 0 || c === 6 ? EDGE : PAPER);
      if (r % 2 === 0) for (let c = 1; c < 6; c++) if (hash(c, r, 7) < 0.72) sq(x0 + c * s, y, INK);   // a line of names
    }
    for (const r of L.ticks) if (r <= Math.min(n, down)) for (const [c, k] of [[3, 0], [4, 1], [5, 0]]) sq(x0 + c * s, t.y + (r + k) * s, TICK);
    for (const r of L.crosses) if (r <= Math.min(n, down)) for (const [c, k] of [[2, -1], [4, -1], [3, 0], [2, 1], [4, 1]]) sq(x0 + c * s, t.y + (r + k) * s, CROSS);
    // ...and on along the ground, the roll at its end.
    const flat = clamp(n - down, 0, room);
    for (let k = 0; k < flat; k++) sq(t.x + out * (k + 0.5) * s - s / 2, ground() - s, k % 3 === 1 ? EDGE : PAPER);
    const end = n > down ? { x: t.x + out * (flat + 1) * s, y: ground() - 2 * s } : { x: t.x, y: t.y + (Math.min(n, down) + 1) * s };
    const bump = n > down ? Math.round(Math.abs(Math.sin(n * 0.9))) * s : 0;
    for (const [c, r, color] of [[-1, 0, EDGE], [0, 0, PAPER], [1, 0, EDGE], [-1, 1, EDGE], [0, 1, PAPER], [1, 1, EDGE]]) sq(end.x + (c - 0.5) * s, end.y + r * s - bump, color);
    // The roller he holds, gold knobs at its ends.
    for (let c = -1; c < 8; c++) sq(x0 + c * s, t.y, c === -1 || c === 7 ? KNOB : ROLLER);
  };
  props.add(L);
  return L;
}
export default {
  label: 'Checks list',
  size: ['medium', null],
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    setShape(me, 'normal', 'front');
    const base = me.anchor && baseOf(me.anchor), q = base?.geom();
    if (!q) return;
    // It rolls out along the ground toward the side with more room.
    const out = q.x2 - me.x >= me.x - q.x1 ? 1 : -1, room = clamp(Math.floor((out > 0 ? q.x2 - me.x : me.x - q.x1) / s) - 3, 0, ALONG);
    let holding = 'both';
    const top = () => {
      const a = handPoint(me, 'L'), b = handPoint(me, 'R');
      if (holding === 'L') return { x: a.x, y: a.y - s };
      return { x: (a.x + b.x) / 2, y: Math.min(a.y, b.y) - s };
    };
    let list = null;
    try {
      // Out it comes, held up before him, and it unrolls down to the ground and on along it.
      Object.assign(p, { armsFront: true, armL: HOLD, armR: HOLD, eyes: 'down', grip: EMPTY });   // (whatever he carries, put away)
      await wait(300, g);
      list = listProp(me, top, () => me.y, out, room);
      fx.star(top().x, top().y - 2 * s, 360);
      const full = () => Math.floor((me.y - top().y) / s) - 1 + room;
      await animate(1100, g, t => { list.len = full() * easeOut(t); });
      // He reads down it, ticking off names, nodding along.
      const evil = naughtyOf(me), here = evil && whileHere(evil);
      const naughty = () => here?.() && evil.evil && !evil.atHome && evil.alpha > 0.5;
      const rows = Math.floor((me.y - top().y) / s) - 2, ticks = [1, 3].filter(r => r <= rows && chance(0.85));
      for (const r of ticks) {
        await animate(380, g, t => { me.bob = Math.round(Math.sin(Math.PI * t) * 0.6 * s); });
        list.ticks.push(r);
      }
      me.bob = 0;
      if (naughty()) {
        // Someone's been naughty: a cross by its name, a look over at it, and a lump of coal.
        const at = Math.sign(evil.x - me.x) || 1;
        p.eyes = at > 0 ? 'right' : 'left';
        pulse(me, 'stretch');
        list.crosses.push(Math.max(2, rows));
        await wait(300, g);
        if (!naughty()) return;
        for (const tell of onNaughty) { try { tell(me, evil); } catch (e) { console.error(e); } }
        const word = say(g, 'Naughty!', 1000).catch(() => {});
        holding = 'L';
        p.armsFront = false;
        p.armR = 'side';
        await wait(150, g);
        if (naughty()) await tossCoal(g, { x: evil.x - at * (evil.shapes.normal.bw / 2 + 2) * evil.s, y: evil.y - 1.5 * s }, { arm: 'R' });
        await word;
        holding = 'both';
        Object.assign(p, { armsFront: true, armR: HOLD });
      } else {
        // Checked twice, to be sure.
        for (let k = 0; k < 2; k++) {
          p.eyes = 'up'; await wait(260, g);
          p.eyes = 'down'; await wait(420, g);
        }
        p.eyes = 'closed';
        if (chance(0.5)) await say(g, 'Nice!', 700);
        else await wait(500, g);
      }
      // It rolls up again.
      p.eyes = 'down';
      const len0 = list.len;
      await animate(700, g, t => { list.len = len0 * (1 - t); });
    } finally {
      if (list) props.delete(list);
      Object.assign(p, { armsFront: false, armL: 'side', armR: 'side', eyes: 'center', grip: null });
      me.bob = 0;
    }
    await wait(200, g);
  },
};
