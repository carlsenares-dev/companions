// Robin Hood never shoots straight at anything. One arrow takes the long way round, with a loop in it, while he looks somewhere else. One
// goes through another that's in the way. And when he blows his horn, there are more bushes about than anybody had thought.
//
// Each lands as a duel wants it (fights.js): the first blow within a second and a half, from afar.

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, clamp, rand, weighted, easeOut } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import { killMite } from '../pests.js';
import { blit, sprite } from '../pixels.js';
import { NOTES } from '../props.js';
import * as fx from '../particles.js';
import { designOf, groundOf, pinned, drawTurned, itemPx, EMPTY, onSurfaceOf } from './weapons.js';
import { markOf, putAway, lodge } from './archery.js';
import { itself } from './heavyblow.js';
import { knockFlying } from './knockback.js';
import { shoots, flies, sticks, endOf, bareArrow } from './robinparts.js';

const missed = mite => mite.foe && (mite.missed || mite.mode === 'off');

// It strikes: a pest goes flying. With nobody there any more, the arrow is in the ground.
async function strikes(g, mite, arrow, dir, far = 9) {
  const me = g.me, at = markOf(mite);
  mite.hit = 1;
  if (missed(mite)) { mite.hit = 0; lodge(me, arrow, mite); return false; }
  props.delete(arrow);
  fx.burst(at.x, at.y, me.s, ['#FFFFFF', ...mite.colors ?? ['#F1E9DA']], 9, 11, 10, 340);
  fx.star(at.x, at.y - me.s, 380);
  if (mite.foe) { killMite(mite); await wait(260, g); } else await knockFlying(g, mite, dir, { far });
  return true;
}
// Done: the bow is on his back again, and he faces you.
function rests(me) {
  putAway(me);
  Object.assign(me.pose, { variant: null, eyes: 'center', armL: 'side', armR: 'side' });
  setShape(me, 'normal', 'front');
}

// ---------- the long way round ----------
const curve = (a, c, b, t) => { const u = 1 - t; return { x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, y: u * u * a.y + 2 * u * t * c.y + t * t * b.y }; };
const scenic = {
  label: 'Scenic route',
  async attack(g, mite) {
    const me = g.me, p = me.pose, { s } = me, dir = Math.sign(mite.x - me.x) || me.face || 1, quick = !!mite.foe;
    let arrow = null;
    try {
      const goal = () => markOf(mite);
      arrow = await shoots(g, goal, { dir, up: 2.15, draw: quick ? 110 : 260, aim: quick ? 60 : 260 });
      // Job done. He turns away and looks at nothing in particular.
      setShape(me, 'normal', 'front');
      Object.assign(p, { variant: null, grip: null, armR: 'side', wrist: 0, eyes: 'closed' });
      const a = { x: arrow.x, y: arrow.y }, r = 6.5 * s, high = Math.max(Math.min(a.y, goal().y) - 13 * s, 2 * r + 6 * s), cx = (a.x + goal().x) / 2;
      // Up, once round, and down on it from above.
      const way = t => {
        const b = goal(), low = { x: cx, y: high };
        if (t < 0.28) return curve(a, { x: lerp(a.x, cx, 0.45), y: high }, low, t / 0.28);
        if (t < 0.72) { const w = (t - 0.28) / 0.44 * 2 * Math.PI; return { x: cx + dir * r * Math.sin(w), y: high - r * (1 - Math.cos(w)) }; }
        return curve(low, { x: b.x, y: high - 2 * s }, b, (t - 0.72) / 0.28);
      };
      await flies(g, arrow, way, quick ? 620 : 1250, t => { if (t > 0.3) p.armR = 'side'; });     // (the bow has kicked by then)
      const hit = arrow; arrow = null;
      const struck = strikes(g, mite, hit, dir);
      struck.catch(() => {});
      // Oh, did it?
      p.variant = 'wink'; p.eyes = 'center';
      if (await struck) await wait(quick ? 250 : 800, g);
      else { p.variant = null; p.eyes = 'wide'; await wait(350, g); }
    } finally {
      if (arrow) props.delete(arrow);
      mite.hit = 0;
      rests(me);
    }
  },
};

// ---------- through another one ----------
// Half an arrow falls to each side.
function halves(me, at, angle) {
  const px = itemPx(me, 'arrow'), t0 = clockNow();
  for (const k of [-1, 1]) {
    const part = px.filter(([c]) => (k < 0 ? c <= 0 : c >= 0)), half = { kind: 'arrow', owner: me, alpha: 1, drawFront(now) {
      const t = (now - t0) / 620;
      if (t >= 1) { props.delete(half); return; }
      half.alpha = t > 0.7 ? 1 - (t - 0.7) / 0.3 : 1;
      drawTurned(part, at.x + k * 9 * me.s * t, Math.min(at.y - 12 * me.s * t + 30 * me.s * t * t, at.floor), me.s, angle + k * (0.4 + 5 * t), me.look, now);
    } };
    props.add(half);
  }
}
const split = {
  label: 'Splits an arrow',
  async attack(g, mite) {
    const me = g.me, p = me.pose, { s } = me, quick = !!mite.foe;
    const dir = Math.sign(mite.x - me.x) || me.face || 1, arrows = [];
    try {
      // The first is a bad one: it's in the ground well before it.
      const near = Math.max(10 * s, Math.abs(mite.x - me.x) - 13 * s), spot = pinned(mite, onSurfaceOf(mite, me.x + dir * near, 2 * s));
      arrows[0] = await shoots(g, spot, { dir, draw: quick ? 90 : 240, aim: quick ? 40 : 200 });
      const from = { x: arrows[0].x, y: arrows[0].y };
      await flies(g, arrows[0], t => { const b = spot(); return { x: lerp(from.x, b.x, t), y: lerp(from.y, b.y, t) }; }, quick ? 110 : 190);
      sticks(me, arrows[0], spot, dir * 2.35);
      if (!quick) {
        p.eyes = 'wide'; await wait(420, g);
        p.eyes = 'closed'; await wait(200, g);
      }
      p.eyes = 'center';
      // The second goes in at its feathers, out at its tip, and on.
      const nock = () => endOf(me, arrows[0]);
      arrows[1] = await shoots(g, nock, { dir, draw: quick ? 90 : 300, aim: quick ? 40 : 300 });
      const b = { x: arrows[1].x, y: arrows[1].y };
      await flies(g, arrows[1], t => { const q = nock(); return { x: lerp(b.x, q.x, t), y: lerp(b.y, q.y, t) }; }, quick ? 90 : 150);
      const q = nock();
      halves(me, { ...q, floor: groundOf(mite) - s }, arrows[0].angle);
      props.delete(arrows[0]);
      fx.star(q.x, q.y, 380);
      fx.burst(q.x, q.y, s, ['#FFFFFF', '#D9CBB6', '#B07A45'], 7, 9, 10, 300);
      await flies(g, arrows[1], t => { const m = markOf(mite); return { x: lerp(q.x, m.x, t), y: lerp(q.y, m.y, t) }; }, quick ? 80 : 130);
      const last = arrows.pop(); arrows.length = 0;
      if (await strikes(g, mite, last, dir, 14)) {
        putAway(me); setShape(me, 'normal', 'front');
        p.variant = 'wink';
        await wait(quick ? 200 : 750, g);
      } else await wait(250, g);
    } finally {
      for (const o of arrows) props.delete(o);
      mite.hit = 0;
      rests(me);
    }
  },
};

// ---------- his horn ----------
const HORN = sprite(`
YY....
WWH...
.HHH.Y
..HHHH
...HHY
`, { H: '#C99A5B', W: '#F3E3C2', Y: '#FFD23F' }, -3, -2);
// One of them: a bush with eyes in it, up out of the ground at at(), and gone again.
function fellow(me, at, face) {
  const { variants } = designOf(me).body, { art } = variants.bush, wide = art[0].length, cut = art.slice(4);
  const px = cut.flatMap((row, r) => [...row].flatMap((ch, c) => (ch === '.' || 'Rr'.includes(ch) ? [] : [[c - (wide >> 1), r - cut.length, '@' + ch]])));
  const eyes = [4, 7].flatMap(c => [[c - (wide >> 1) + (face > 0 ? 1 : 0), 5 - cut.length, '#2A1A12'], [c - (wide >> 1) + (face > 0 ? 1 : 0), 6 - cut.length, '#2A1A12']]);
  const o = { kind: 'bush', owner: me, up: 0, alpha: 1, face, drawFront(now) {
    const q = at(), { ctx } = env, x = Math.round(q.x), y = Math.round(q.y), { s } = me, h = cut.length;
    if (o.up <= 0) return;
    ctx.save();
    ctx.beginPath(); ctx.rect(x - 12 * s, y - 30 * s, 24 * s, 30 * s); ctx.clip();
    blit([...px, ...eyes], x, y + Math.round((1 - o.up) * h) * s, s, now, me.look);
    ctx.restore();
  } };
  props.add(o);
  return o;
}
const horn = {
  label: 'Merry men',
  async attack(g, mite) {
    const me = g.me, p = me.pose, { s } = me, dir = Math.sign(mite.x - me.x) || me.face || 1, quick = !!mite.foe, gone = [];
    try {
      setShape(me, 'side', 'side', dir);
      await wait(quick ? 90 : 200, g);
      Object.assign(p, { armR: 2.05, grip: EMPTY, eyes: 'closed' });
      const blown = { kind: 'horn', owner: me, alpha: 1, blow: 0, drawFront(now) {
        const x = me.x + me.face * 7 * s, y = me.y - 7.5 * s;
        blit(me.face > 0 ? HORN.map(([c, r, k]) => [-c, r, k]) : HORN, Math.round(x), Math.round(y - Math.round(blown.blow) * s), s, now, null);
      } };
      props.add(blown); gone.push(blown);
      let note = 0;
      await animate(quick ? 380 : 900, g, t => {
        blown.blow = Math.sin(t * Math.PI * 3) * 0.6;
        if (t < note) return;
        note += quick ? 0.4 : 0.22;
        fx.emit({ kind: 'sprite', art: NOTES[Math.random() < 0.5 ? 0 : 1].map(([c, r]) => [c, r, '#D9A21E']), x: me.x + dir * 13 * s, y: me.y - 10 * s, vx: dir * 8 * s, vy: -rand(3, 8) * s, life: 700, scale: Math.max(1, Math.round(s * 0.5)), wobble: true });
      });
      // A bush. Another bush. All round it. (None where he stands himself: those come up on the other side, too.)
      const clear = x => Math.abs(x - me.x) > 15 * s, men = [];
      const spots = [-22, -13, 13, 22].map((d, i) => { const x = mite.x + d * s; return clear(x) ? x : mite.x + dir * [31, 40, 31, 40][i] * s; }).map(x => pinned(mite, onSurfaceOf(mite, x, 6 * s))).filter((at, i) => !i || clear(at().x));
      for (const at of spots) { const man = fellow(me, at, Math.sign(mite.x - at().x) || 1); men.push(man); gone.push(man); }
      p.eyes = 'center';
      await animate(quick ? 260 : 520, g, t => men.forEach((m, i) => { m.up = easeOut(clamp((t - i * 0.15) / 0.5, 0, 1)); }));
      if (!quick) await wait(480, g);
      // And every one of them has a bow.
      const arrows = spots.map(at => { const q = at(); return bareArrow(me, { x: q.x, y: q.y - 7 * s, angle: 0 }); });
      gone.push(...arrows);
      const starts = arrows.map(a => ({ x: a.x, y: a.y })), o = mite.foe && itself(mite);
      await animate(quick ? 190 : 260, g, t => arrows.forEach((a, i) => {
        // (Whoever gets out of the way comes down where a bush is: that one ducks, and doesn't shoot.)
        if (o?.bbox && mite.mode === 'off' && spots[i]().x + 11 * s > o.bbox.l && spots[i]().x - 11 * s < o.bbox.r) { men[i].up *= 0.6; if (i) props.delete(a); }
        const m = markOf(mite), b = starts[i], lift = o && mite.mode === 'off' ? 0 : 8 * s, x = lerp(b.x, m.x, t), y = lerp(b.y, m.y, t) - 4 * lift * t * (1 - t);
        Object.assign(a, { x, y, angle: Math.atan2(m.x - b.x, -(m.y - b.y - 4 * lift * (1 - 2 * t))) });
      }));
      for (const a of arrows.slice(1)) props.delete(a);
      await strikes(g, mite, arrows[0], dir, 6);
      props.delete(blown);
      p.armR = 'up'; p.grip = null;
      await wait(quick ? 150 : 600, g);
      await animate(quick ? 160 : 300, g, t => men.forEach(m => { m.up = Math.min(m.up, 1 - t); }));
    } finally {
      for (const o of gone) props.delete(o);
      mite.hit = 0;
      rests(me);
    }
  },
};

const FAR = 90;                  // how far apart a blow of his still lands in a duel (screen-size pixels)
const MOVES = [
  { id: 'loop', move: scenic, near: 2, far: 3, duel: 2, reach: FAR },
  { id: 'split', move: split, near: 1, far: 3, duel: 2, reach: FAR },
  { id: 'horn', move: horn, near: 2.5, far: 2, duel: 2.5, reach: FAR, power: 2 },
];

export default {
  label: 'Trick shots',
  range: 'far',
  moves: MOVES,
  showcase: MOVES.map(({ move }) => [move.label, move.attack]),
  async attack(g, mite) {
    const me = g.me, far = Math.abs(mite.x - me.x) > 24 * me.s;
    const m = weighted(MOVES, ({ id, near, far: off }) => (id === me.lastMove ? 0 : far ? off : near));
    me.lastMove = m.id;
    await m.move.attack(g, mite);
  },
};
