// Asleep under its own tails (the Kitsune): it turns round once and lies down, its tails open to a fan over its back, and
// one after another they close over it like a blanket, until only its nose and the tips of its ears look out. One foxfire
// stays lit beside it as a night light and burns higher and lower with its breath. Now and then a tail slips off, and is
// pulled back in. Waking, the fan opens again, and out goes the light.
//
// Its design draws it lying down without its tails as the side look "tucked"; the tails are drawn here, each turning at
// its root.

import { wait, animate, lerp, clamp, rand, easeInOut, easeOut } from '../core.js';
import { setShape, snapShape, sitsToSleep } from '../companion.js';
import { changesBy } from '../changes.js';
import { props } from '../stage.js';
import { square } from '../pixels.js';
import { inkAt } from '../ink.js';
import * as fx from '../particles.js';
import { flare } from './kitsunebi.js';
import { drawLight, sizeOf } from './foxlights.js';
import { veiled, unveiled } from './veiled.js';

// One tail is the tallest of its design's three: those rows and columns of what it has behind it, seen from the side. Toward
// its root (the last rows) it gets narrower. ROOT is where that sits in the look "tucked".
const W = 5, N = 11, FROM = 3, NARROW = { 9: 1, 10: 2 };
const ROOT = [-1, 5];
// How far each is turned from upright (radians, toward its nose): all together behind it, open, and closed over it.
const BUNCH = [-0.35, -0.3, -0.2, -0.1, 0], OPEN = [0.35, -0.05, -0.45, -0.85, -1.25], SHUT = [0.5, 0.76, 1.02, 1.28, 1.54];
const TAILS = OPEN.length;
const SLIP = { first: [5000, 7000], again: [12000, 20000], ms: 4200 };

// Its breath (-1 to 1), and how high the night light burns with it.
const breathing = now => Math.sin(now / 1100), burns = now => 0.7 + 0.28 * breathing(now), LEAN = 900, leans = now => Math.floor(now / LEAN) % 2;

const tails = new WeakMap();
function tailOf(body, face) {
  if (!tails.has(body)) {
    const px = body.side.behind[0][2].slice(0, N).flatMap((row, r) => [...row.slice(FROM, FROM + W)].flatMap((ch, c) => (ch === '.' || Math.abs(c - 2) > 2 - (NARROW[r] ?? 0) ? [] : [square(c, r, '@' + ch, inkAt(body, 'sideBehind.0', c + FROM, r))])));
    tails.set(body, { 1: px, [-1]: px.map(([c, ...rest]) => [W - 1 - c, ...rest]) });
  }
  return tails.get(body)[face];
}

// Its tails laid behind it or over it: gear.turn[i] how far each is turned, gear.over[i] whether it lies over it.
const fanned = (me, gear) => rig => {
  const { face } = me, px = tailOf((me.look.design || me.design).body, face), limb = i => ({ limb: { px, w: W, n: N, pivot: [face * (rig.L0 + ROOT[0] + 0.5), rig.top + ROOT[1] + 0.5], ox: -W / 2, oy: -N + 0.5, angle: face * gear.turn[i] } });
  const all = [...gear.turn.keys()];
  return [...all.filter(i => !gear.over[i]).reverse().map(limb), ...rig.layers, ...all.filter(i => gear.over[i]).map(limb)];
};

export default {
  label: 'Tail blanket',
  sleep: {
    zeds: me => ({ x: me.x + me.face * 3 * me.s, y: me.y - 12 * me.s }),
    async fallAsleep(g) {
      const me = g.me, p = me.pose, look = me.design.body.side?.variants?.tucked, dir = me.face || 1;
      sitsToSleep(me);
      if (!look) return;
      p.sit = false;
      for (const d of [dir, -dir, dir]) { setShape(me, 'side', 'side', d); await wait(280, g); }
      // Down it goes, and its tails open.
      const gear = me.napGear = { turn: [...BUNCH], over: BUNCH.map(() => false), next: 0, since: -Infinity };
      Object.assign(p, { variant: 'tucked', legs: 'none', armL: 'none', armR: 'none', eyes: 'center' });
      me.target = { bw: look.art[0].length, bh: look.art.length, leg: 0, view: 'side', face: dir };
      snapShape(me);
      veiled(me, fanned(me, gear), () => gear.turn.map((a, i) => `${Math.round(a * 20)}${gear.over[i] ? '+' : ''}`).join());      // (a twentieth: half a square at a tail's tip)
      fx.puff(me.x, me.y - 2 * me.s, me.s);
      await animate(620, g, t => { gear.turn = BUNCH.map((a, i) => lerp(a, OPEN[i], easeOut(t))); });
      // Its night light.
      const light = gear.light = changesBy({ kind: 'nightlight', owner: me, size: 0, drawFront: now => drawLight(me, me.x + me.face * 11 * me.s, me.y - 2 * me.s, me.sleeping ? burns(now) : light.size, leans(now), now) },
        now => (now - gear.since < SLIP.ms ? now : `${sizeOf(burns(now))}|${Math.floor(now / LEAN)}`));     // (the tails with it: they hardly move, but for one that slips)
      props.add(light);
      flare(me, me.x + dir * 11 * me.s, me.y - 4 * me.s, 4, 4);
      await animate(420, g, t => { light.size = 0.7 * t; });
      await wait(200, g);
      // One tail after another.
      const each = 480, apart = 300;
      await animate(each + apart * (TAILS - 1), g, t => {
        const ms = t * (each + apart * (TAILS - 1));
        gear.turn = OPEN.map((a, i) => { const k = clamp((ms - i * apart) / each, 0, 1); gear.over[i] = k > 0.25; return lerp(a, SHUT[i], easeInOut(k)) + 0.1 * Math.sin(Math.PI * clamp((k - 0.7) / 0.3, 0, 1)); });
        if (ms > apart) p.eyes = 'closed';
      });
      await wait(300, g);
    },
    sleeping(me, now) {
      const gear = me.napGear;
      if (!gear) return;
      gear.next ||= now + rand(...SLIP.first);
      if (now > gear.next) { gear.since = now; gear.next = now + rand(...SLIP.again); }
      const breath = breathing(now), ms = now - gear.since, slip = ms < SLIP.ms ? easeInOut(clamp(ms / 1200, 0, 1)) * (1 - easeInOut(clamp((ms - 3000) / 1200, 0, 1))) : 0;
      gear.turn = SHUT.map((a, i) => a - 0.035 * (1 + breath) * (1 - i * 0.18));
      gear.turn[0] = lerp(gear.turn[0], -0.95, slip);
      gear.light.size = burns(now);
    },
    async wakeUp(g) {
      const me = g.me, p = me.pose, gear = me.napGear;
      if (gear) {
        const from = [...gear.turn], burnt = gear.light.size;
        p.eyes = 'center';
        await wait(260, g);
        await animate(760, g, t => {
          gear.turn = from.map((a, i) => { const k = clamp(t * 1.5 - i * 0.12, 0, 1); gear.over[i] = k < 0.6; return lerp(a, OPEN[i], easeOut(k)); });
        });
        await animate(220, g, t => { gear.light.size = burnt * (1 - t); });
        fx.emit({ kind: 'square', x: me.x + me.face * 11 * me.s, y: me.y - 5 * me.s, vy: -6 * me.s, life: 420, size: 0.5, color: '#AEB7C6', shrink: true, fade: 1 });
        await animate(260, g, t => { gear.turn = OPEN.map((a, i) => lerp(a, BUNCH[i], easeInOut(t))); });
        props.delete(gear.light);
      }
      unveiled(me);
      Object.assign(p, { variant: null, legs: 'stand', eyes: 'center' });
      setShape(me, 'side', 'side', me.face);
      snapShape(me);
      await wait(250, g);
      setShape(me, 'normal', 'front');
      await wait(200, g);
    },
    cutShort(me) {
      if (me.napGear?.light) props.delete(me.napGear.light);
      unveiled(me);
      if (me.pose.variant === 'tucked') me.pose.variant = null;
    },
  },
};
