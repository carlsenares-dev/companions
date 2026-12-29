// Knocking things off edges, as every cat does (Bastet): a little jar of blue faience stands at the
// end of whatever she's on. She goes and sits by it. She looks at it. She looks at you. She gives it
// a tap, and it wobbles. She looks at you again... and slowly pushes it over the edge. It drops and
// shatters below, and she looks up at the ceiling, all innocence, whistling. On the floor, with no
// edge to push it off, she paws it over and it rolls away and cracks.

import { clockNow } from '../clock.js';
import { tick, wait, animate, clamp, rand, pick, easeInOut } from '../core.js';
import { setShape } from '../companion.js';
import { props } from '../stage.js';
import { NOTES } from '../props.js';
import * as fx from '../particles.js';
import { travelTo, baseOf } from '../travel.js';
import { FLOOR, surfaceBelow } from '../world.js';
import { standHere } from '../acts.js';
import { sitDown, standUp } from './sitdown.js';
import { strike } from './catposes.js';
import { drawTurned } from './weapons.js';

// The jar, standing on its foot at (0, 0): a gold rim, a blue body with a band of turquoise lotus.
const COLORS = { G: '#FFD23F', B: '#2F6FD0', b: '#1D4C9A', T: '#46D1C0' };
const JAR = [
  '.GGG.',
  '..B..',
  '.BBB.',
  'BbTbB',
  'BBBBB',
  '.bbb.',
].flatMap((row, r, rows) => [...row].flatMap((ch, c) => (ch === '.' ? [] : [[c - 2, r - rows.length, COLORS[ch]]])));
const SHARDS = Object.values(COLORS);
const NOTE = NOTES[0].map(([c, r]) => [c, r, '#FFD23F']);
const G = 300;                   // gravity, her pixels per second squared

// The jar as a prop behind everyone: its foot where home() says (on her surface, which may move),
// pushed dx along it, or anywhere once it's off it (free: { x, y }); tipped `angle` (radians) about
// its foot.
function jarProp(me, home) {
  const o = { kind: 'jar', owner: me, dx: 0, free: null, angle: 0, alpha: 0 };
  o.at = () => o.free || { x: home().x + o.dx, y: home().y };
  o.draw = now => { const q = o.at(); drawTurned(JAR, q.x, q.y + me.s / 2, me.s, o.angle, null, now); };
  props.add(o);
  return o;
}

// It breaks: shards fly and settle on the ground at y, and fade.
function shatter(me, x, y, n = 12) {
  const s = me.s;
  for (let k = 0; k < n; k++) fx.emit({ kind: 'square', x: x + rand(-2, 2) * s, y: y - rand(0, 2) * s, vx: rand(-14, 14) * s, vy: -rand(6, 16) * s, g: 70 * s,
    life: rand(500, 800), size: rand(0.5, 0.9), color: pick(SHARDS), fade: 1 });
  fx.burst(x, y - s, s, ['#FFFFFF', '#E9E2D8'], 6, 10, 0, 260);
}

// She looks at you (turned to the front), with her eyes: 'center' (at you), 'up' (innocence).
async function lookAtYou(g, eyes = 'center', ms = 700) {
  await standUp(g);
  g.me.pose.eyes = eyes;
  await wait(ms, g);
}

export default {
  label: 'Drops vase',
  size: 'big',
  async idle(g) {
    const me = g.me, p = me.pose, s = me.s;
    standHere(me);
    const base = me.anchor && baseOf(me.anchor), q = base?.geom();
    if (!q || me.anchor.rest !== 'stand') return;
    // An edge near enough to go to (not the floor's), and her side of it.
    const ends = base === FLOOR ? [] : [[q.x1, -1], [q.x2, 1]].filter(([x]) => Math.abs(x - me.x) < 60 * s && Math.abs(q.x2 - q.x1) > 30 * s);
    const edge = ends.sort((a, b) => Math.abs(a[0] - me.x) - Math.abs(b[0] - me.x))[0];
    const dir = edge ? edge[1] : (me.x + 14 * s < q.x2 ? 1 : -1);
    if (edge) await travelTo({ ledge: base, dx: edge[0] - dir * 12 * s - q.x1, rest: 'stand' }, g, 'walk');
    const at = q => (edge ? (dir > 0 ? q.x2 : q.x1) - dir * 3 * s : null), dx0 = edge ? null : me.x + dir * 10 * s - q.x1;
    const where = () => { const r = base.geom() || q; return { x: edge ? at(r) : r.x1 + dx0, y: r.y }; };
    let jar = null;
    try {
      jar = jarProp(me, where);
      await animate(400, g, t => { jar.alpha = t; });
      // She looks at it. She looks at you.
      setShape(me, 'normal', 'front');
      p.eyes = dir > 0 ? 'right' : 'left';
      await wait(800, g);
      p.eyes = 'center';
      await wait(900, g);
      // A tap: it wobbles.
      await sitDown(g, dir);
      strike(me, 'swat', dir);
      await animate(500, g, t => { jar.angle = dir * 0.22 * Math.sin(t * Math.PI * 3) * (1 - t); if (t > 0.3 && p.variant === 'swat') strike(me, 'sit', dir); });
      jar.angle = 0;
      // She looks at you again...
      await lookAtYou(g, 'center', 1000);
      // ...and slowly pushes it over.
      await sitDown(g, dir);
      strike(me, 'swat', dir);
      if (edge) {
        await animate(700, g, t => { jar.dx = dir * 3 * s * easeInOut(t); jar.angle = dir * 0.5 * Math.max(0, (t - 0.6) / 0.4); });
        // Over it goes, and down, and smash.
        strike(me, 'sit', dir);
        p.eyes = 'down';
        const a = jar.at(), floor = surfaceBelow(a.x + dir * 3 * s, a.y + 1).g.y, t0 = clockNow(), a0 = jar.angle;
        jar.free = { ...a };
        for (;;) {
          await tick(g);
          const t = (clockNow() - t0) / 1000;
          jar.free = { x: a.x + dir * 6 * s * t, y: Math.min(floor, a.y + 0.5 * G * s * t * t) }; jar.angle = a0 + dir * 5 * t;
          if (jar.free.y >= floor) break;
        }
        props.delete(jar);
        shatter(me, jar.free.x, floor);
        jar = null;
      } else {
        // It topples over and rolls away, and cracks.
        await animate(600, g, t => { jar.angle = dir * (Math.PI / 2) * easeInOut(clamp(t * 1.6, 0, 1)); });
        strike(me, 'sit', dir);
        await animate(700, g, t => { jar.dx = dir * 9 * s * Math.sin(t * Math.PI / 2); jar.angle = dir * (Math.PI / 2 + t * Math.PI); });
        shatter(me, jar.at().x, jar.at().y, 6);
        await animate(500, g, t => { jar.alpha = 1 - t; });
        props.delete(jar);
        jar = null;
      }
      await wait(500, g);
      // All innocence: eyes on the ceiling, whistling a little tune.
      await lookAtYou(g, 'up', 0);
      for (let k = 0; k < 2; k++) {
        fx.emit({ kind: 'sprite', art: NOTE, x: me.x + 5 * s, y: me.y - 18 * s, vx: rand(1, 3) * s, vy: -5 * s, life: 900, scale: Math.max(1, Math.round(s * 0.6)), wobble: true });
        await wait(450, g);
      }
      await wait(400, g);
      p.eyes = 'center';
      await wait(200, g);
      p.eyes = 'closed';                                           // a slow, innocent blink
      await wait(500, g);
      p.eyes = 'center';
      await wait(300, g);
    } finally {
      if (jar) props.delete(jar);
    }
  },
};
