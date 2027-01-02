// A school of sharks: called up by the sea god (seacall.js), the ground around the pest turns to
// open sea and fins come cutting through it, circling the pest closer and closer. Then the biggest
// bursts up out of the water right under it, jaws wide, snaps it up and falls back in with a great
// splash. The fins go round once more and sink, and the sea is ground again.
//
// The sea is the companion's (water.js); the sharks are sharks.

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, rand, easeOut, easeInOut } from '../core.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { killMite } from '../acts.js';
import { groundOf, onSurfaceOf, pinned } from './weapons.js';
import { waterOf, pool, splash, drops, bubbles, turnedPx } from './water.js';

const SKIN = { G: '#7D8E9C', g: '#A9B8C4', d: '#55636F', w: '#EEF3F6', E: '#14181C', T: '#62717E', k: '#3B4650', t: '#FFFFFF', m: '#B0384A' };
const art = rows => rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c, r, SKIN[ch]]])));
// A shark facing right, its middle at (8, 4): jaws shut, and wide open.
const SHUT = art([
  '.........d......',
  '........dG......',
  'T......dGGGGg...',
  'TT..GGGGGGGGGGg.',
  '.TGGGGGGGGGGEGGG',
  'TT.GGGwwwwwwwwk.',
  'T....wwwwwwww...',
  '.......k........',
]);
const OPEN = art([
  '.........d....gG',
  '........dG..gGGk',
  'T......dGGGGGEk.',
  'TT..GGGGGGGGGt.t',
  '.TGGGGGGGGGGmmm.',
  'TT.GGGwwwwwwwt.t',
  'T....wwwwwwwwwww',
  '.......k........',
]);
const MID = [8, 4];
const FIN = art(['..d', '.dG', 'dGg']);
const SEA = 17;                  // the patch of sea, its pixels from its middle to its rim
const FINS = 3;

export default {
  label: 'A school of sharks',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, s = me.s, water = waterOf(me), toward = Math.sign(me.x - mite.x) || -1, duel = !!mite.foe;
    const ground = () => groundOf(mite);
    const mid = pinned(mite, onSurfaceOf(mite, mite.x, SEA * s));
    const sea = pool(me, mid().x, mid().y, water, { r: 0, look: 'calm' });
    if (props.has(mite)) { props.delete(mite); props.add(mite); }   // (the pest over the water)
    // The fins, going round on the water; and the big one, under it until it leaps.
    const fins = Array.from({ length: FINS }, (_, i) => ({ a: (i / FINS) * Math.PI * 2, r: SEA - 3, up: 0 }));
    const big = { x: 0, y: 99, angle: 0, open: false, shown: false, dir: -toward };
    let last = clockNow();
    const school = { kind: 'sharks', owner: me, alpha: 1, draw(now) {
      const m = mid(), dt = Math.min(0.05, (now - last) / 1000), list = [];
      last = now;
      for (const f of fins) {
        f.a += dt * (duel ? 8 : 2.4);
        if (f.up <= 0) continue;
        const x = Math.cos(f.a) * f.r, y = Math.sin(f.a) * f.r * 0.28, way = Math.sin(f.a) > 0 ? -1 : 1, rise = Math.round((1 - f.up) * 3);
        for (const [c, r, color] of FIN) if (r + rise < 3) list.push([Math.round(x) + (way > 0 ? c : 2 - c), Math.round(y) + r - 3 + rise, color]);
        list.push([Math.round(x) - way * 2, Math.round(y), water[0]], [Math.round(x) - way * 3, Math.round(y), water[1]]);   // its wake
      }
      const ctx = env.ctx;
      for (const [c, r, color] of list) { ctx.fillStyle = color; ctx.fillRect(Math.round(m.x + (c - 0.5) * s), Math.round(m.y + r * s), s, s); }
    } };
    const leaper = { kind: 'shark', owner: me, alpha: 1, drawFront() {
      if (!big.shown) return;
      const m = mid(), ctx = env.ctx;
      ctx.save();
      ctx.beginPath(); ctx.rect(-1e5, -1e5, 2e5, m.y + 1e5); ctx.clip();       // only what's out of the water
      for (const [c, r, color] of turnedPx(big.open ? OPEN : SHUT, big.angle, big.dir, MID)) { ctx.fillStyle = color; ctx.fillRect(Math.round(big.x + (c - 0.5) * s), Math.round(big.y + (r - 0.5) * s), s, s); }
      ctx.restore();
    } };
    props.add(school); props.add(leaper);
    try {
      // The ground turns to sea around it, and the fins come cutting through, circling closer.
      await animate(duel ? 240 : 600, g, t => { sea.r = SEA * easeOut(t); Object.assign(sea, mid()); });
      for (const f of fins) animate(duel ? 160 : 400, g, t => { f.up = t; }).catch(() => {});
      await animate(duel ? 720 : 1500, g, t => { Object.assign(sea, mid()); for (const f of fins) f.r = lerp(SEA - 3, 8, easeInOut(t)); if (Math.random() < 0.15) drops(me, mid().x + rand(-10, 10) * s, mid().y, water, { n: 1, speed: 10 }); });
      // The fins dive; a moment; then the big one bursts up out of the water under it, jaws wide.
      await animate(duel ? 100 : 250, g, t => { for (const f of fins) f.up = 1 - t; });
      bubbles(me, mite.x, ground(), water, 4);
      if (!duel) await wait(350, g);
      const m0 = mid(), x0 = mite.x - big.dir * 5 * s, top = ground() - 16 * s;
      big.shown = true; big.open = true;
      splash(me, x0, m0.y, water, 1.6);
      // Where its open mouth is (its pixels ahead of its middle, turned with it).
      const mouth = () => ({ x: big.x + Math.cos(big.angle) * 6 * big.dir * s, y: big.y + Math.sin(big.angle) * 6 * big.dir * s });
      let caught = false;
      mite.ledge = null;
      await animate(420, g, t => {
        const e = easeOut(t);
        big.x = lerp(x0, mite.x, e * 0.6); big.y = lerp(m0.y + 12 * s, top, e);
        big.angle = big.dir * -lerp(1.35, 0.7, e);
        const q = mouth();
        if (!caught && q.y <= mite.y - s) { caught = true; mite.hit = 1; fx.burst(mite.x, mite.y - s, s, ['#FFFFFF', water[0], ...mite.colors.slice(0, 2)], 8, 9, 20, 300); }
        if (caught) { mite.x = q.x; mite.y = q.y + 1.5 * s; mite.face = big.dir; }   // up it goes in its jaws
      });
      // Snap: it's gone.
      big.open = false;
      if (!mite.missed) mite.hit = 1;
      fx.burst(mite.x, mite.y - 2 * s, s, ['#FFFFFF', water[0], ...mite.colors.slice(0, 2)], 10, 10, 20, 320);
      fx.star(mite.x, mite.y - 4 * s, 360);
      if (!mite.missed) mite.alive = false;                    // (in a duel: snapped at nothing)
      props.delete(mite);
      // It turns over at the top and falls back in with a great splash.
      const x1 = big.x, y1 = big.y;
      await animate(480, g, t => {
        big.x = x1 + big.dir * 9 * s * t; big.y = y1 + (m0.y + 12 * s - y1) * t * t - Math.sin(Math.PI * t) * 3 * s;
        big.angle = big.dir * lerp(-0.7, 1.4, t);
      });
      big.shown = false;
      splash(me, x1 + big.dir * 7 * s, m0.y, water, 2);
      // The fins go round once more, sink, and the sea is ground again. (In a duel it closes over the big one at once.)
      if (!duel) {
        for (const f of fins) { f.r = 9; animate(300, g, t => { f.up = t; }).catch(() => {}); }
        await wait(900, g);
        await animate(300, g, t => { for (const f of fins) f.up = 1 - t; });
      }
      await animate(duel ? 340 : 500, g, t => { sea.r = SEA * (1 - easeInOut(t)); });
    } finally {
      props.delete(school); props.delete(leaper); props.delete(sea);
    }
    if (mite.alive && !mite.missed) killMite(mite);
  },
};
