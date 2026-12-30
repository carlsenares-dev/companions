// Rattling his chains and bells, as Krampus does going through a village: he plants his hooves,
// throws up his arms and shakes all over, the rusty chain round his middle clanking and the bells
// on it ringing, little notes flying off them; a look round to see who jumped, and once more,
// grinning. clank() is that sound for his other moves (a stomp, a landing, every other step).
//
// The bells are where his design says ("bells": [[col, row], ...] in its body and side view), the
// chain is his belt row ("belt"), both in his skin's colors (its "Y" and "K").

import { clockNow } from '../clock.js';
import { may, wait, animate, rand, pick, chance, env, lerp, easeInOut } from '../core.js';
import { setShape, pulse, handPoint } from '../companion.js';
import { standHere } from '../acts.js';
import { blendHex, opaque } from '../color.js';
import { layOver, takeOff } from '../look-over.js';
import { props } from '../stage.js';
import { NOTES } from '../props.js';
import * as fx from '../particles.js';
import { bodyPoint } from './snooze.js';

// His bells on screen, front or side-on, turned with him (none: under his middle).
export function bellsOf(me) {
  const body = me.design.body, side = me.view === 'side' && body.side;
  const at = (side ? body.side.bells : body.bells) || [[body.art[0].length / 2, body.art.length - 2]];
  return at.map(cell => bodyPoint(me, cell));
}

// A color of his skin, by palette letter.
const tone = (me, k) => me.look.color('@' + k, 0, 0, clockNow());

// A clank of his chain and bells: `notes` little notes ring off a bell, and `links` bits of chain
// jump and fall back (rust, in his skin's chain colors).
export function clank(me, { notes = 1, links = 3 } = {}) {
  const s = me.s, bells = bellsOf(me), brass = [tone(me, 'Y'), tone(me, 'y')], rust = [tone(me, 'K'), tone(me, 'k')];
  const k = Math.max(1, Math.round(s * 0.55));
  for (let i = 0; i < notes; i++) {
    const b = pick(bells);
    fx.emit({ kind: 'sprite', art: pick(NOTES).map(([c, r]) => [c, r, brass[i % 2]]), x: b.x + rand(-1, 1) * s, y: b.y - 3 * s,
      vx: rand(-5, 5) * s, vy: -rand(5, 9) * s, life: 760, scale: k });
    fx.emit({ kind: 'square', x: b.x, y: b.y, life: 220, size: 0.7, color: '#FFFFFF', fade: 0.9 });
  }
  const belt = bodyPoint(me, [me.design.body.art[0].length / 2, (me.view === 'side' && me.design.body.side?.belt) || me.design.body.belt || me.design.body.art.length - 3]);
  for (let i = 0; i < links; i++) {
    fx.emit({ kind: 'square', x: belt.x + rand(-4, 4) * s, y: belt.y, vx: rand(-7, 7) * s, vy: -rand(4, 9) * s, g: 60 * s,
      life: rand(260, 420), size: rand(0.5, 0.7), color: rust[i % 2], fade: 1 });
  }
}

// One good shake, arms up: he jiggles all over for ms while his chains and bells clatter.
export async function shake(g, ms = 700) {
  const me = g.me, p = me.pose;
  Object.assign(p, { armL: 'up', armR: 'up' });
  me.rotAround = 'feet';
  let next = 0;
  try {
    await animate(ms, g, t => {
      const k = Math.floor(t * ms / 70);
      me.rot = (k % 2 ? 1 : -1) * 0.05 * Math.sin(Math.PI * t);
      p.armL = k % 2 ? 'up' : 2.6; p.armR = k % 2 ? 2.6 : 'up';
      if (t * ms > next) { next += 110; clank(me, { notes: chance(0.6) ? 1 : 0, links: 2 }); }
    });
  } finally { me.rot = 0; Object.assign(p, { armL: 'side', armR: 'side' }); }
}

// His belt chain hangs between his hands and swings twice each way.
async function quiet(g) {
  const me = g.me, p = me.pose, { eyes, armL, armR, armsFront } = p, { target } = me;
  if (!me.anchor) return;
  setShape(me, 'normal', 'front');
  const LINKS = 15;
  let swing = 0;
  const chain = { kind: 'sprite', owner: me, alpha: 0, drawFront() {
    const ctx = env.ctx, s = me.s, left = handPoint(me, 'L'), right = handPoint(me, 'R');
    for (let i = 0; i < LINKS; i++) {
      const t = i / (LINKS - 1), dip = 4 * t * (1 - t);
      const x = lerp(left.x, right.x, t) + swing * dip * 1.4 * s;
      const y = lerp(left.y, right.y, t) + dip * (3 - 0.35 * Math.abs(swing)) * s;
      ctx.fillStyle = tone(me, i % 2 ? 'Y' : 'K');
      ctx.fillRect(Math.round(x - s / 2), Math.round(y - s / 2), s, s);
    }
  } };
  const belt = { make(under) {
    return Object.assign(Object.create(under), { moves: true, color(tag, c, r, now, ink) {
      const color = under.color(tag, c, r, now, ink);
      if (tag === '@R' || tag === '@r' || tag === '@X') {
        return color.slice(0, 7) + Math.round(opaque(color) * (1 - chain.alpha)).toString(16).padStart(2, '0');
      }
      if (tag !== '@K' && tag !== '@k') return color;
      return blendHex(color, under.color(tag === '@K' ? '@B' : '@b', c, r, now, ink), chain.alpha) + color.slice(7);
    } });
  } };
  try {
    await wait(650, g);
    p.eyes = 'down';
    p.armsFront = true;
    layOver(me, belt);
    props.add(chain);
    await animate(1250, g, t => {
      chain.alpha = easeInOut(t);
      p.armL = p.armR = -1.25 * chain.alpha;
    });
    await animate(6400, g, t => {
      swing = Math.sin(t * 4 * Math.PI) * Math.sin(t * Math.PI) ** 2;
      p.armL = -1.25 + 0.27 * swing;
      p.armR = -1.25 - 0.27 * swing;
    });
    p.eyes = 'closed';
    await animate(1250, g, t => {
      chain.alpha = 1 - easeInOut(t);
      p.armL = p.armR = -1.25 * chain.alpha;
    });
  } finally {
    props.delete(chain);
    takeOff(me, belt);
    Object.assign(p, { eyes, armL, armR, armsFront });
    me.target = target;
  }
}

export default {
  label: 'Shakes chains',
  size: 'small',
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me, p = me.pose;
    standHere(me);
    setShape(me, 'normal', 'front');
    try {
      pulse(me, 'squash');
      await wait(220, g);
      await shake(g, 800);
      // Did anyone jump? A look this way and that.
      for (const eyes of chance(0.5) ? ['left', 'right'] : ['right', 'left']) { p.eyes = eyes; await wait(rand(380, 560), g); }
      p.eyes = 'center';
      await wait(200, g);
      // Once more, for luck, and a pleased grin.
      await shake(g, 520);
      p.eyes = 'closed';
      pulse(me, 'stretch');
      await wait(500, g);
    } finally { p.eyes = 'center'; }
  },
};
