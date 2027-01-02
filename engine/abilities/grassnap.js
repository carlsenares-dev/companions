// Asleep in the grass (the Wolpertinger), which is why nobody ever finds one: it makes sure that nobody is looking,
// scratches itself a hollow and lies down in it under its own wings, and a tuft of mountain grass closes over it. All
// that stands out is its antlers, like two twigs, and a butterfly takes them for that and sits down on one. Now and then
// an ear comes up out of the grass, listens this way and that, and goes down again. Waking, its eyes are open first;
// then it shakes the blades off.
//
// Its design draws it lying there as the look "nest", without ears and wings: those are drawn here, as they move.

import { env, wait, animate, lerp, clamp, rand, pick, easeInOut, easeOut } from '../core.js';
import { setShape, snapShape, pulse, pointOf } from '../companion.js';
import { baseOf } from '../travel.js';
import { standHere } from '../acts.js';
import { clockNow } from '../clock.js';
import { changesBy } from '../changes.js';
import { props } from '../stage.js';
import { blit, shift, sprite, square } from '../pixels.js';
import { veiled, unveiled } from './veiled.js';
import { inkAt } from '../ink.js';
import * as fx from '../particles.js';

// ---------- the grass ----------
const GREEN = { l: '#9CCB5C', g: '#6DA544', G: '#4B8638', d: '#35652F' }, BACK = { l: '#5E9440', g: '#4B8638', G: '#3C7233', d: '#2F5B2C' };
const WIDE = 11;                                // columns to either side of its middle
// How high each blade is: in front low before its face and high beside it, behind it higher still.
const ROUGH = [0, -2, 1, -1, 2, -3, 1, 0, -2, 2, -1, 1, -2, 0, 2, -1, -3, 1, 0, -1, 2, -2, 0];
const mound = (c, top) => top * Math.sqrt(1 - (c / (WIDE + 1)) ** 2);
const front = c => Math.max(2, Math.round((Math.abs(c) < 5 ? 3.7 + Math.abs(c) * 0.3 : mound(c, 8.6)) + ROUGH[c + WIDE] * 0.6));
const back = c => Math.max(2, Math.round(mound(c, 8.4) + ROUGH[WIDE - c] * 0.7));
// Edelweiss in it: [column, row], and a star.
const STARS = [[-8, -5], [7, -3]], STAR = [[0, -1, '#FFFFFF'], [-1, 0, '#FFFFFF'], [1, 0, '#FFFFFF'], [0, 1, '#E8EDE2'], [0, 0, '#F2C84B']];

// The blades of one side of the tuft: `grown` how far it has closed (from its edges to the middle), `parted` how far it
// has opened again before its face, `sway` the breeze at each tip in squares.
function bladesPx(high, color, { grown, parted }, sway) {
  const px = [];
  for (let c = -WIDE; c <= WIDE; c++) {
    const k = clamp(grown * 2.2 - (1 - Math.abs(c) / WIDE) * 1.2, 0, 1), open = Math.abs(c) < 5 ? parted : 0, h = Math.round(high(c) * easeOut(k) * (1 - 0.45 * open));
    const lean = c * 0.16 + sway(c), odd = (c + WIDE) % 2;
    for (let r = 1; r <= h; r++) px.push([c + Math.round(lean * (r / high(c)) ** 2), -r, color[r > h - 2 ? (odd ? 'l' : 'g') : r < 3 ? 'd' : odd ? 'g' : 'G']]);
  }
  return px;
}

// What is calm here changes on one slow beat, all of it together. The breeze: a few blades beside each other bend at a time.
const beatAt = now => Math.floor(now / 900);
const breeze = (c, now) => Math.round(Math.sin(beatAt(now) * 0.6 + Math.floor((c + WIDE) / 6) * 1.4) * 0.8);

// The tuft round where it lies, behind it and before it.
function grassProps(me, base, listens) {
  const o = { kind: 'grass', owner: me, grown: 0, parted: 0, shake: 0 };
  const draw = (high, color, stars) => now => {
    const q = base?.geom(), { s } = me;
    const sway = c => breeze(c, now) + o.shake * Math.sin(now / 45 + c);
    let px = bladesPx(high, color, o, sway);
    if (stars && o.grown > 0.8) for (const [c, r] of STARS) { const dx = Math.round(sway(c) * 0.6); px.push([c, r + 2, GREEN.d], ...shift(STAR, c + dx, r)); }
    // (None of it over the end of what it lies on.)
    if (q) px = px.filter(([c]) => me.x + (c - 0.5) * s >= q.x1 && me.x + (c + 0.5) * s <= q.x2);
    blit(px, me.x - s / 2, me.y, s, now, null);
  };
  o.draw = draw(back, BACK, false);
  o.drawFront = draw(front, GREEN, true);
  changesBy(o, now => (listens(now) ? now : [-WIDE, -5, 1, 7].map(c => breeze(c, now)).join()));       // (an ear that comes up with it)
  props.add(o);
  return o;
}

// ---------- the butterfly ----------
const TAGS = { B: '#3E7BE0', b: '#7FB4FF', w: '#FFFFFF', k: '#4A3F63' };
// Its wings from open to shut, its feet at (0, 0).
const WINGS = [`
wB...Bw
BbBkBbB
.BbkbB.
..BkB..`, `
.wB.Bw.
.BbkbB.
.BbkbB.
..BkB..`, `
..w.w..
..BkB..
..BkB..
..BkB..`].map(art => sprite(art, TAGS, -3, -4));
const COMES = 2600, GOES = 1500;                // how long it takes to come, and to fly off

function butterflyProp(me) {
  const side = pick([-1, 1]), b = { kind: 'butterfly', owner: me, side, t0: clockNow(), left: null };
  const twig = () => pointOf(me, [side < 0 ? 1 : 11, 0]);
  const opens = now => Math.round(1 - Math.cos(beatAt(now) * 0.7));
  b.drawFront = now => {
    const { s } = me, at = twig(), comes = clamp((now - b.t0) / COMES, 0, 1), goes = b.left === null ? 0 : (now - b.left) / GOES;
    if (goes >= 1) { props.delete(b); return; }
    const far = goes > 0 ? goes : 1 - easeOut(comes), flies = far > 0.02;
    const x = at.x + side * far * 17 * s + (flies ? Math.sin(now / 210) * 2 * s * Math.min(1, far * 4) : 0), y = at.y - s / 2 - far * 15 * s + (flies ? Math.sin(now / 150) * 1.5 * s * Math.min(1, far * 4) : 0);
    // Flying it beats its wings; sitting it opens and shuts them slowly.
    const beat = flies ? Math.floor(now / 90) % 2 * 2 : opens(now), a = env.ctx.globalAlpha;
    env.ctx.globalAlpha = a * (goes > 0 ? 1 - goes ** 3 : clamp(comes * 5, 0, 1));
    blit(WINGS[beat], Math.round(x) - s / 2, Math.round(y), s, now, null);
    env.ctx.globalAlpha = a;
  };
  changesBy(b, now => (now < b.t0 + COMES ? now : opens(now)));
  props.add(b);
  return b;
}

// ---------- ears and wings ----------
// Its ears (the columns of them in its drawing; what a hat covers, with a row more to stand on), and its wings, as its
// design has them behind it.
const EARS = [4, 7], EAR = 4;
const parts = new WeakMap();
function partsOf(body) {
  if (!parts.has(body)) {
    const cells = (art, key, dc = 0, w = Infinity) => art.flatMap((row, r) => [...row.slice(dc, dc + w)].flatMap((ch, c) => (ch === '.' ? [] : [square(c, r, '@' + ch, inkAt(body, key, c + dc, r))])));
    const ears = EARS.map(c => cells(body.art.slice(0, EAR), 'front', c, 2));
    for (const px of ears) px.push(...px.filter(([, r]) => r === EAR - 1).map(([c, r, ...rest]) => square(c, r + 1, ...rest)));
    parts.set(body, { ears, wings: (body.behind ?? []).slice(0, 2).map(([, , art], i) => ({ px: cells(art, `behind.${i}`), w: art[0].length, n: art.length })) });
  }
  return parts.get(body);
}

// (Asked for in every frame: the person can change its hat while it sleeps.)
const hatted = me => me.outfit.head !== 'none' || !!me.look.wear?.head;

// Its ears behind its head, each `gear.ears[i]` = { up, turn }, and its wings over it, `gear.cover` how far.
const dressed = (me, gear) => rig => {
  const at = (c, r) => [rig.L0 + c, rig.top + r], own = partsOf((me.look.design || me.design).body);
  const ears = gear.ears.map(({ up, turn }, i) => ({ limb: { px: own.ears[i], w: 2, n: EAR + 1, pivot: at(EARS[i] + 1, EAR + 1 + (1 - up) * 5), ox: -1, oy: -EAR - 1, angle: turn } }));
  const wings = own.wings.map(({ px, w, n }, i) => { const dir = i ? 1 : -1, k = gear.cover; return { limb: { px, w, n, pivot: at(6.5 + dir * lerp(6.5, 3, k), 9), ox: -w / 2, oy: -n / 2, angle: dir * lerp(0, 0.35, k) } }; });
  return [...(hatted(me) ? [] : ears), ...rig.layers, ...wings];
};

// Earth it scratches up, and blades it shakes off.
const bits = (me, colors, n, up) => { for (let i = 0; i < n; i++) fx.emit({ kind: 'square', x: me.x + rand(-7, 7) * me.s, y: me.y - rand(0, up) * me.s, vx: rand(-9, 9) * me.s, vy: -rand(7, 15) * me.s, g: 42 * me.s, life: rand(380, 620), size: rand(0.5, 0.9), color: pick(colors), fade: 1 }); };
const EARTH = ['#7A5638', '#94704C', '#5E4029'];
const LISTENS = { first: [7000, 9000], again: [15000, 23000], ms: 5200 };

function lies(me, on) {
  const p = me.pose, look = (me.look.design || me.design).body.variants?.nest;
  Object.assign(p, { variant: on && look ? 'nest' : null, legs: on ? 'none' : 'stand' });
  setShape(me, 'normal', 'front');
  if (on) me.target.leg = 0;
  snapShape(me);
}

export default {
  label: 'Nap in the grass',
  sleep: {
    zeds: me => ({ x: me.x - 2 * (me.napGear?.butterfly?.side ?? 0) * me.s, y: me.y - 14 * me.s }),
    async fallAsleep(g) {
      const me = g.me, p = me.pose;
      standHere(me);
      setShape(me, 'normal', 'front');
      // Is anybody looking? No.
      for (const eyes of ['left', 'right']) { p.eyes = eyes; await wait(480, g); }
      p.eyes = 'down';
      for (let i = 0; i < 3; i++) { pulse(me, 'squash'); bits(me, EARTH, 5, 1); await wait(230, g); }
      // Down into it, and the grass closes.
      const gear = me.napGear = { ears: [{ up: 1, turn: 0 }, { up: 1, turn: 0 }], cover: 0, next: 0, since: -Infinity, grass: null };
      gear.grass = grassProps(me, me.anchor && baseOf(me.anchor), now => now - gear.since < LISTENS.ms);
      lies(me, true);
      veiled(me, dressed(me, gear), () => [gear.cover, ...gear.ears.flatMap(e => [e.up, e.turn])].map(v => Math.round(v * 10)).join());
      p.eyes = 'half';
      await animate(700, g, t => { gear.cover = easeInOut(t); });
      p.eyes = 'closed';
      await animate(1300, g, t => {
        gear.grass.grown = t;
        gear.ears.forEach((ear, i) => { ear.up = 1 - easeInOut(clamp(t * 2 - 0.4 - i * 0.6, 0, 1)); });
      });
      await wait(200, g);
    },
    sleeping(me, now) {
      const gear = me.napGear;
      if (!gear) return;
      gear.slept ??= now;
      if (!gear.butterfly && now - gear.slept > 900) gear.butterfly = butterflyProp(me);
      gear.next ||= now + rand(...LISTENS.first);
      if (now > gear.next) { gear.since = now; gear.next = now + rand(...LISTENS.again); gear.which = pick([0, 1]); }
      const ms = now - gear.since, ear = gear.ears[gear.which ?? 0], up = ms < LISTENS.ms ? easeInOut(clamp(ms / 900, 0, 1)) * (1 - easeInOut(clamp((ms - 4200) / 1000, 0, 1))) : 0;
      ear.up = up;
      ear.turn = up * 0.45 * Math.sin(clamp((ms - 900) / 3200, 0, 1) * 2 * Math.PI);
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose, gear = me.napGear;
      if (gear) {
        // First its eyes, in the grass.
        await animate(300, g, t => { gear.grass.parted = easeInOut(t); });
        for (const eyes of ['center', 'left', 'right', 'center']) { p.eyes = eyes; await wait(330, g); }
        if (gear.butterfly) gear.butterfly.left = clockNow();
        const ups = gear.ears.map(ear => ear.up);
        await animate(320, g, t => { gear.ears.forEach((ear, i) => { ear.up = lerp(ups[i], 1, easeOut(t)); ear.turn *= 1 - t; }); });
        // And then it shakes it all off.
        gear.grass.shake = 1.5;
        for (let i = 0; i < 3; i++) { bits(me, Object.values(GREEN), 7, 8); await animate(170, g, t => { me.rot = 0.07 * Math.sin(t * 2 * Math.PI); gear.grass.grown = 1 - (i + t) / 3; gear.cover = 1 - (i + t) / 3; }); }
        props.delete(gear.grass);
      }
      me.rot = 0;
      unveiled(me);
      lies(me, false);
      pulse(me, 'stretch');
      p.eyes = 'center';
      await wait(200, g);
    },
    cutShort(me) {
      const gear = me.napGear;
      if (gear) props.delete(gear.grass);
      if (gear?.butterfly) gear.butterfly.left ??= clockNow();
      unveiled(me);
      me.rot = 0;
      if (me.pose.variant === 'nest') me.pose.variant = null;
    },
  },
};
