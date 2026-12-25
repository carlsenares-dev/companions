// Wrapping a pest up as a present and sending it off, the elf's way: a roll of wrapping paper in its
// hand, a swing, and it flings a sheet that sails over and drops over the pest, which wriggles under
// it; the paper folds itself into a box with a twinkle, ribbon and bow and all. The elf cheers, and
// off goes the present up into the sky with a jingle, to the North Pole, gone in a twinkle; it waves
// it goodbye. From afar, so in a duel it keeps its distance; there the present is as big as the other
// one, who looks out from under the lid, hops about in it and bursts out again (wrapOther).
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
import { presentProp, presentAt, confetti, PAPERS } from './sack.js';
import { jingle, GOLD } from './jingle.js';
import { eyeRows, grab, homeOf, put, sizeOf, throwOut } from './caught.js';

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

// The other one wrapped up, in a duel, in its own pixels: the sheet over all of it, or a box it looks out of with the lid, ribbon and bow
// on its head. at(): { x, y } its feet, `up` how far it is lifted in there.
function wrapped(owner, F, paper) {
  const [P, L, shade, ribbon] = PAPERS[paper], { w, h } = sizeOf(F), W = (w + 2) | 1, half = (W - 1) / 2, deep = Math.max(3, -eyeRows(F)[1] - 1);
  const o = { kind: 'wrapped', owner, box: false, open: false, x: F.x, y: F.y, up: 0, jig: 0, deep };
  // (Rows from the feet up: 1 is the lowest.)
  const drape = Array.from({ length: h + 1 }, (_, r) => r + 1).flatMap(r => Array.from({ length: W }, (_, i) => i - half)
    .filter(c => Math.abs(c) <= half - Math.max(0, r - h + 1))
    .map(c => [c, -r, r === 1 ? shade : r > h - 1 ? L : (c * 3 + r * 5) % 11 === 0 ? ribbon : (c + r) % 7 === 0 ? L : P]));
  const box = Array.from({ length: deep }, (_, r) => r + 1).flatMap(r => Array.from({ length: W }, (_, i) => i - half).map(c => [c, -r, Math.abs(c) <= 0 || r === Math.ceil(deep / 2) ? ribbon : r === 1 ? shade : r === deep ? L : P]));
  const lid = [...Array.from({ length: 2 }, (_, r) => r).flatMap(r => Array.from({ length: W + 2 }, (_, i) => i - half - 1).map(c => [c, r - 2, c === 0 ? ribbon : r ? P : L])),
    ...[[-2, -4], [-3, -4], [-3, -5], [-1, -3], [0, -3], [1, -3], [2, -4], [3, -4], [3, -5]].map(([c, r]) => [c, r, ribbon])];
  o.lid = lid;
  o.head = () => ({ x: o.x + o.jig * F.s, y: o.y - (o.up + h - 1) * F.s });
  o.drawFront = now => {
    const k = F.s, x = o.x - k / 2 + o.jig * k;
    if (!o.box) { blit(drape.map(([c, r, color]) => [c + (r < -h / 2 ? Math.round(Math.sin(now / 40)) : 0), r, color]), x, o.y, k, now, null); return; }
    blit(box, x, o.y, k, now, null);
    if (!o.open) blit(lid, x, o.head().y, k, now, null);
  };
  props.add(o);
  return o;
}

// In a duel: the sheet drops over the other, who kicks about under it; then it's a present, the lid on its head, and it
// looks out from under it. It hops, once, twice, and bursts out in a shower of paper.
async function wrapOther(g, mite) {
  const me = g.me, p = me.pose, s = me.s, dir = Math.sign(mite.x - me.x) || 1, arm = dir > 0 ? 'R' : 'L', key = 'arm' + arm, F = mite.foe, k = F.s;
  standHere(me);
  setShape(me, 'normal', 'front');
  p.eyes = dir > 0 ? 'right' : 'left';
  let sheet = null, gift = null;
  try {
    sheet = sheetProp(me, { held: () => { const q = handPoint(me, arm); return { x: q.x, y: q.y + 2 * s }; } });
    p[key] = 'up';
    await wait(200, g);
    p[key] = 'hold';
    sheet.look = 'fly';
    const { h } = sizeOf(F), far = Math.abs(F.x - me.x) / s;
    await arc(g, sheet, presentAt(sheet), () => ({ x: mite.foe.x, y: mite.foe.y - h * 0.6 * k }), clamp(far * 11, 300, 560), clamp(far * 0.25, 6, 14));
    const { paper } = sheet, colors = PAPERS[paper];
    if (!grab(mite)) {                                   // (over nobody: it sails down)
      const y = sheet.y;
      await animate(300, g, t => { sheet.y = y + (groundOf(mite) - y) * t; });
      sheet.look = 'draped';
      await wait(120, g);
      return;
    }
    props.delete(sheet); sheet = null;
    gift = wrapped(me, F, paper);
    const home = homeOf(mite), up = Math.max(0, gift.deep + 1 + eyeRows(F)[1]), at = (dx, high = 0) => { const q = home(); gift.jig = dx; gift.x = q.x; gift.y = q.y - high * k; put(mite, { x: q.x + dx * k, y: gift.y - gift.up * k }); };
    p[key] = 'side';
    pulse(me, 'squash');
    fx.burst(F.x, F.y, k, ['#E9E2D8', '#D8CFC2'], 6, 6, 0, 260);
    // It kicks about under there...
    await animate(280, g, t => at(Math.round(Math.sin(t * 19))));
    // ...and is a present.
    gift.box = true; gift.up = up;
    fx.star(F.x, F.y - (h + 5) * k, 480);
    fx.burst(F.x, F.y - h / 2 * k, k, [colors[1], colors[3], '#FFFFFF'], 10, 9, 0, 300);
    Object.assign(p, { armL: 'up', armR: 'up', variant: 'cheer', eyes: 'closed' });
    jingle(me, 2);
    await wait(150, g);
    for (let n = 0; n < 2; n++) await animate(190, g, t => at(Math.round(Math.sin(t * Math.PI * 2)), 3 * Math.sin(Math.PI * t)));
    // It bursts open, and out it comes.
    at(0);
    const q = gift.head();
    gift.open = true;
    fx.emit({ kind: 'sprite', art: gift.lid, x: q.x, y: q.y, vx: -dir * 26 * k, vy: -44 * k, g: 110 * k, life: 620, scale: k, fade: 1 });
    confetti(q.x, q.y, k, colors, 16);
    const out = throwOut(g, mite, home, { ms: 440, high: 11 });
    out.catch(() => {});
    await wait(180, g);
    confetti(gift.x, gift.y - 3 * k, k, colors, 12);
    props.delete(gift);
    await out;
    mite.down();
  } finally {
    for (const o of [sheet, gift]) if (o) props.delete(o);
    Object.assign(p, { armL: 'side', armR: 'side', variant: null, eyes: 'center' });
  }
}

export default {
  label: 'Gift wrap',
  range: 'far',
  async attack(g, mite) {
    if (mite.foe) return wrapOther(g, mite);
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
      mite.alive = false; props.delete(mite);
      p[key] = 'side';
      // It wriggles in there; the paper folds up into a present, and off it goes.
      box = await wrapUp(g, sheet, { wiggle: 650 });
      sheet = null;
      Object.assign(p, { armL: 'up', armR: 'up', variant: 'cheer', eyes: 'closed' });
      jingle(me, 2);
      await wait(450, g);
      Object.assign(p, { armL: 'side', armR: 'side', variant: null, eyes: dir > 0 ? 'right' : 'left' });
      const going = sendOff(g, box, dir);
      going.catch(() => {});
      jingle(me);
      // Bye-bye.
      for (let k = 0; k < 2; k++) { p[key] = 'up'; await wait(170, g); p[key] = 'hold'; await wait(150, g); }
      await going;
      box = null;
    } finally {
      for (const o of [sheet, box]) if (o) props.delete(o);
      Object.assign(p, { [key]: 'side', variant: null, eyes: 'center' });
    }
  },
};
