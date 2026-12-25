// Wrapping a pest up as a present and sending it off, the elf's way: a roll of wrapping paper in its
// hand, a swing, and it flings a sheet that sails over and drops over the pest, which wriggles under
// it; the paper folds itself into a box with a twinkle, ribbon and bow and all. The elf cheers, and
// off goes the present up into the sky with a jingle, to the North Pole, gone in a twinkle; it waves
// it goodbye. From afar, so in a duel it keeps its distance; there it wraps the other up (it's back
// a moment later).
//
// sheetProp(), wrapUp() and sendOff() are for its workshop too (workshop.js): a toy wrapped there.

import { wait, animate, clamp, rand, pick, easeOut } from '../core.js';
import { setShape, pulse, handPoint } from '../companion.js';
import { standHere } from '../acts.js';
import { props } from '../stage.js';
import { blit } from '../pixels.js';
import * as fx from '../particles.js';
import { arc } from './pebble.js';
import { groundOf } from './weapons.js';
import { presentProp, presentAt, PAPERS } from './sack.js';
import { jingle, GOLD } from './jingle.js';

// The sheet of wrapping paper, its bottom middle at (0, 0), in its paper's colors (P the paper, L its
// light, p its shade, d the dots in its ribbon's color): rolled up in the hand, fluttering through
// the air (two frames), draped over something, and folded into a box.
const LOOKS = {
  roll: ['LP', 'Pd', 'LP', 'Pp'],
  fly: ['..LLLL.', '.PdPPdP', 'PPPPPP.', '.pPpp..'],
  flap: ['.LLLLL.', 'PPdPPdP', '.PPPPP.', '..ppp..'],
  draped: ['..LLL..', '.LPdPP.', 'PPPPPdP', 'PdPPPPP', 'ppppppp'],
  folded: ['LLLLL', 'PPPPP', 'PdPPP', 'PPPdP', 'ppppp'],
};
const sheetPx = (look, paper) => {
  const rows = LOOKS[look], colors = { P: paper[0], L: paper[1], p: paper[2], d: paper[3] };
  return rows.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - Math.floor(row.length / 2), r - rows.length, colors[ch]]])));
};

// The sheet as a prop in front of everyone: its look, in paper `paper` (0..PAPERS.length - 1), its
// bottom middle at x, y or held (a function giving that point every frame); shake: it wriggles.
export function sheetProp(owner, { paper = Math.floor(rand(0, PAPERS.length)), look = 'roll', x = owner.x, y = owner.y, held = null } = {}) {
  const o = { kind: 'wrapping', owner, paper, look, x, y, held, shake: 0, alpha: 1 };
  o.drawFront = now => {
    const at = o.held ? o.held() : o, s = owner.s;
    const jig = o.shake ? Math.round(Math.sin(now / 30) * o.shake) * s : 0, hop = o.shake && Math.sin(now / 47) > 0.7 ? -s : 0;
    const look = o.look === 'fly' && Math.floor(now / 90) % 2 ? 'flap' : o.look;
    blit(sheetPx(look, PAPERS[o.paper]), at.x - s / 2 + jig, at.y + hop, s, now, null);
  };
  props.add(o);
  return o;
}

// The draped sheet (wriggling a while, if something's under it) folds itself into a present with a
// twinkle, ribbon and bow and all. Returns the present (a prop: sack.js).
export async function wrapUp(g, sheet, { wiggle = 0 } = {}) {
  const me = g.me, s = me.s;
  if (wiggle) { sheet.shake = 1; await wait(wiggle, g); sheet.shake = 0; }
  sheet.look = 'folded';
  fx.burst(sheet.x, sheet.y - 3 * s, s, [PAPERS[sheet.paper][1], '#FFFFFF'], 5, 6, 0, 260);
  await wait(200, g);
  const box = presentProp(me, { paper: sheet.paper, x: sheet.x, y: sheet.y });
  props.delete(sheet);
  fx.star(sheet.x, sheet.y - 7 * s, 480);
  fx.burst(sheet.x, sheet.y - 6 * s, s, [PAPERS[sheet.paper][3], '#FFFFFF'], 8, 9, 0, 360);
  return box;
}

// Off it goes, up into the sky with a jingle and a trail of sparkles, gone in a twinkle.
export async function sendOff(g, box, dir, ms = 1300) {
  const s = g.me.s, from = presentAt(box);
  box.held = null;
  await animate(ms, g, t => {
    const k = easeOut(t);
    box.x = from.x + dir * (k * 14 + Math.sin(t * 9) * 1.5) * s;
    box.y = from.y - (t * t * 70 + k * 8) * s;
    box.alpha = t < 0.7 ? 1 : (1 - t) / 0.3;
    if (Math.random() < 0.6) fx.emit({ kind: 'square', x: box.x + rand(-2, 2) * s, y: box.y + rand(-1, 1) * s, vy: rand(2, 6) * s, life: rand(300, 500), size: rand(0.4, 0.7), color: pick(GOLD), shrink: true, fade: 0.9 });
  });
  fx.star(box.x, box.y - 3 * s, 520);
  props.delete(box);
}

export default {
  label: 'Wraps it up as a present',
  range: 'far',
  async attack(g, mite) {
    const me = g.me, p = me.pose, s = me.s, dir = Math.sign(mite.x - me.x) || 1, arm = dir > 0 ? 'R' : 'L', key = 'arm' + arm;
    standHere(me);
    setShape(me, 'normal', 'front');
    p.eyes = dir > 0 ? 'right' : 'left';
    let sheet = null, box = null;
    try {
      // A roll of paper in its hand, a swing...
      sheet = sheetProp(me, { held: () => { const h = handPoint(me, arm); return { x: h.x, y: h.y + 2 * s }; } });
      p[key] = 'up';
      await wait(260, g);
      p[key] = 'hold';
      // ...and it flings the sheet, which sails over and drops over the pest.
      sheet.look = 'fly';
      const at = { x: mite.x, y: groundOf(mite) }, far = Math.abs(at.x - me.x) / s;   // (on the ground under it)
      await arc(g, sheet, presentAt(sheet), at, clamp(far * 14, 360, 760), clamp(far * 0.25, 6, 18));
      sheet.look = 'draped';
      pulse(me, 'squash');
      fx.burst(at.x, at.y - 2 * s, s, ['#E9E2D8', '#D8CFC2'], 5, 5, 0, 260);
      mite.alive = false; props.delete(mite);            // wrapped up (in a duel: taken away a while)
      p[key] = 'side';
      // It wriggles in there; the paper folds up into a present, and off it goes.
      box = await wrapUp(g, sheet, { wiggle: mite.foe ? 250 : 650 });
      sheet = null;
      if (!mite.foe) {
        Object.assign(p, { armL: 'up', armR: 'up', variant: 'cheer', eyes: 'closed' });
        jingle(me, 2);
        await wait(450, g);
        Object.assign(p, { armL: 'side', armR: 'side', variant: null, eyes: dir > 0 ? 'right' : 'left' });
      }
      const going = sendOff(g, box, dir, mite.foe ? 800 : 1300);
      going.catch(() => {});
      jingle(me);
      // Bye-bye.
      if (!mite.foe) for (let k = 0; k < 2; k++) { p[key] = 'up'; await wait(170, g); p[key] = 'hold'; await wait(150, g); }
      await going;
      box = null;
    } finally {
      for (const o of [sheet, box]) if (o) props.delete(o);
      Object.assign(p, { [key]: 'side', variant: null, eyes: 'center' });
    }
  },
};
