// The king of the animals (Nila, the blue jackal of the fable): he sits on a red cushion, and friends come over
// and bow. Then somebody howls, far away. He won't. He's a king. He bites his teeth together, he trembles, he
// can't help it: he throws up his head and howls back with all his heart, and his crown flies off. It lands on
// a friend's head. They look at each other for a while. Then he gets down and bows, as is only right.
//
// With nobody about he sits there all the same, and it's the howl far away that answers him.
//
// Friends need the host's hooks.playWith (runtime/index.js), and only what every companion has (walking, its
// eyes, a turn at its feet). court() is the scene with every run token, his own first, for the gallery.

import { clockNow } from '../clock.js';
import { may, easeInOut, wait, animate, chance, lerp, isCurrent, easeOut } from '../core.js';
import { cast, setShape, pulse } from '../companion.js';
import { travelTo, baseOf } from '../travel.js';
import { FLOOR, castleLeft } from '../world.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import { say } from '../speech.js';
import * as fx from '../particles.js';
import { free, sameSurface, asOne } from './company.js';
import { headTop } from './ontop.js';
import { strike } from './catposes.js';
import { bodyPoint } from './snooze.js';
import { crownProp, crowned, topOf, redyed, noCrown, howlRings, farHowl, pose, onFours, tremble } from './bluedye.js';

const AGAIN = 4 * 60000;         // with friends at most once in this long (ms), at normal activity
const NEAR = 110, MOST = 2;      // how far off friends may stand (its pixels), and how many come
const UP = 3;                    // how high his cushion is
const CUSHION = sprite(['y.RRRRRRRRRRR.y', '.RrRRRRRRRRRdR.', 'y.ddddddddddd.y'].join('\n'), { R: '#C8324A', r: '#EE6A74', d: '#8E1F38', y: '#F6C343' }, -7, -3);

// Where a friend stands to bow: on `side` of him, in front of his cushion, or null where there's no room.
function place(me, F, side) {
  const base = baseOf(me.anchor), q = base.geom(), s = F.s;
  if (!q || q.at) return null;
  const x = me.x + side * (9 * me.s + (F.shapes.normal.bw / 2 + 6) * s), half = (F.shapes.normal.bw / 2 + 2) * s;
  return x - half >= q.x1 && x + half <= (base === FLOOR ? castleLeft() : q.x2) ? { ledge: base, dx: x - q.x1, rest: 'stand' } : null;
}
// Down with the head, toward `dir`, and up again.
async function bow(g, dir, ms = 1500, deep = 0.3) {
  const me = g.me;
  me.rotAround = 'feet'; me.pose.eyes = 'closed';
  try { await animate(ms, g, t => { me.rot = dir * deep * Math.min(1, 4 * Math.sin(Math.PI * t)); }); } finally { me.rot = 0; me.pose.eyes = 'center'; }
}

async function reign([g, ...friends]) {
  const me = g.me, p = me.pose, s = me.s, side = friends.length ? Math.sign(friends[0].me.x - me.x) || 1 : chance(0.5) ? 1 : -1;
  standHere(me); friends.forEach(f => standHere(f.me));
  if (!me.anchor) return;
  let cushion = null, crown = null, bare = null;
  const all = fn => Promise.all(friends.map(fn)), look = eyes => friends.forEach(f => { f.me.pose.eyes = eyes(f.me); });
  const at = o => (o.x < me.x ? 'right' : 'left');                  // (which way a friend looks to see him)
  try {
    // Up onto his cushion.
    setShape(me, 'normal', 'front');
    cushion = { kind: 'cushion', redraw: 'still', owner: me, draw(now) { blit(CUSHION, me.x, me.y, s, now, null); } };
    props.add(cushion);
    fx.puff(me.x, me.y - 2 * s, s);
    await animate(260, g, t => { me.jump = (UP * t + 4 * 5 * t * (1 - t)) * s; });
    me.jump = UP * s;
    pose(me, 'throne');
    p.eyes = 'closed';
    await wait(450, g);
    fx.star(me.x + 2 * s, me.y - 20 * s, 480);
    p.eyes = 'center';
    if (friends.length) {
      await Promise.all([say(g, 'Bow to your king!', 1100), all(async (f, i) => {
        const to = place(me, f.me, i ? -side : side) || place(me, f.me, i ? side : -side);
        await wait(i * 260, f);
        if (to) await travelTo(to, f);
      })]);
      if (!me.anchor || friends.some(f => !sameSurface(me, f.me))) return;
      p.eyes = 'closed';
      await all((f, i) => wait(i * 180, f).then(() => bow(f, Math.sign(me.x - f.me.x) || 1)));
      look(at);
    } else {
      // Nobody there. That doesn't bother a king. Well.
      for (const eyes of ['left', 'right', 'center']) { p.eyes = eyes; await wait(480, g); }
    }
    p.eyes = 'center';
    await wait(500, g);
    // Awoooo...
    await farHowl(g, side, 1100);
    p.eyes = 'wide';
    await wait(420, g);
    pose(me, 'held'); p.eyes = side > 0 ? 'right' : 'left';
    await tremble(g, 900, 0.7);
    p.eyes = 'closed';
    const again = farHowl(g, side, 1500);
    again.catch(() => {});
    await tremble(g, 1500, 1.6);
    await again;
    pose(me, 'oo'); p.eyes = 'wide';
    await wait(160, g);
    // He can't help it.
    strike(me, 'howl', side);
    if (crowned(me)) {
      crown = crownProp(me); bare = redyed(me, noCrown);
      const from = headTop(me), F = friends[0]?.me;
      crown.x = from.x; crown.y = from.y;
      const goal = () => { const q = F && topOf(F); return q ? { x: q.x, y: q.y - s } : { x: me.x + side * 12 * s, y: me.y - 2 * s }; };
      const fly = animate(1150, g, t => { const q = goal(); crown.x = lerp(from.x, q.x, t); crown.y = lerp(from.y, q.y, t) - 4 * 14 * s * t * (1 - t); crown.rot = side * Math.PI * 4 * easeOut(t); });
      fly.catch(() => {});
      fly.then(() => { if (F && crown) { crown.rot = 0; crown.on = goal; F.pose.eyes = 'up'; pulse(F, 'squash'); } }, () => {});
    }
    const mouth = () => bodyPoint(me, me.design.body.side.variants.howl.mouths[0]);
    const howls = async n => {
      const call = say(g, 'Awooooooo!', 500 * n);
      call.catch(() => {});
      for (let k = 0; k < n; k++) { const q = mouth(); howlRings(me, q.x, q.y, side); await wait(240, g); me.bob = -Math.round(s * 0.5); await wait(240, g); me.bob = 0; }
      await call;
    };
    look(o => 'wide');
    await howls(4);
    if (!friends.length) {
      // And far away somebody answers him.
      await farHowl(g, side, 1200);
      fx.heart(me.x + side * 4 * s, me.y - 19 * s, s);
      await howls(3);
      await wait(300, g);
    }
    // Oh.
    if (crown && !friends.length) { crown.x = me.x + side * 12 * s; crown.y = me.y - 2 * s; crown.rot = 0; }
    pose(me, 'throne'); p.eyes = friends.length ? (side > 0 ? 'right' : 'left') : 'left';
    look(at);
    await wait(900, g);
    if (friends.length && crown) {
      const fK = friends[0], K = fK.me, other = friends[1];
      if (other) other.me.pose.eyes = K.x < other.me.x ? 'left' : 'right';
      p.eyes = 'wide'; await wait(500, g);
      K.pose.eyes = 'closed';
      await happyHop(fK, 1);
      // Then that is the king.
      await animate(200, g, t => { me.jump = (UP * (1 - t) + 4 * 3 * t * (1 - t)) * s; });
      me.jump = 0;
      onFours(me, 'side', side);
      props.delete(cushion); cushion = null;
      fx.puff(me.x, me.y - 2 * s, s);
      await wait(180, g);
      const bows = [bow(g, side, 1700, 0.24)];
      if (other) bows.push(bow(other, Math.sign(K.x - other.me.x) || 1, 1700));
      await Promise.all(bows);
      if (K.bbox) fx.heart(K.x, K.bbox.t - 5 * K.s, K.s);
      await wait(350, g);
      // A king gives his crown away, too.
      const from = { x: crown.x, y: crown.y };
      onFours(me);
      crown.on = null;
      p.eyes = 'up'; K.pose.eyes = at(K);
      await animate(560, g, t => { const q = headTop(me); crown.x = lerp(from.x, q.x, t); crown.y = lerp(from.y, q.y + 2 * s, t) - 4 * 10 * s * t * (1 - t); crown.rot = -side * Math.PI * 2 * t; });
    } else if (crown) {
      // Did anybody see that?
      for (const eyes of ['right', 'left', 'center']) { p.eyes = eyes; await wait(380, g); }
      const from = { x: crown.x, y: crown.y };
      await animate(520, g, t => { const q = headTop(me); crown.x = lerp(from.x, q.x, t); crown.y = lerp(from.y, q.y + 2 * s, t) - 4 * 8 * s * t * (1 - t); crown.rot = -side * Math.PI * 2 * t; });
    }
    if (crown) { props.delete(crown); crown = null; bare(); bare = null; pulse(me, 'squash'); }
    p.eyes = 'closed'; await wait(300, g); p.eyes = 'center';
    await wait(500, g);
  } finally {
    if (cushion) props.delete(cushion);
    if (crown) props.delete(crown);
    bare?.();
    if (isCurrent(g)) { me.jump = 0; me.bob = 0; me.rot = 0; onFours(me); p.eyes = 'center'; }
    for (const f of friends) if (isCurrent(f)) f.me.pose.eyes = 'center';
  }
}
export const court = tokens => (tokens.length > 2 ? asOne(reign)(tokens) : reign(tokens));

// On his cushion he pricks his ears, clamps his mouth shut, then looks straight at us.
async function quiet(g) {
  const me = g.me, p = me.pose;
  standHere(me);
  if (!me.anchor) return;
  const cushion = { kind: 'cushion', owner: me, alpha: 0, draw(now) { blit(CUSHION, me.x, me.y, me.s, now, null); } };
  const sit = k => { cushion.alpha = k; me.jump = Math.round(UP * k) * me.s; };
  props.add(cushion);
  try {
    setShape(me, 'normal', 'front');
    await animate(1200, g, t => sit(easeInOut(t)));
    pose(me, 'throne');
    await wait(1350, g);
    p.eyes = 'left';
    await animate(1100, g, t => { me.rot = -0.13 * easeInOut(t); });
    pose(me, 'held');
    await wait(900, g);
    p.eyes = 'closed';
    await animate(1500, g, t => { me.rot = -0.13 * (1 - easeInOut(t)); });
    await wait(800, g);
    pose(me, 'throne');
    await wait(650, g);
    p.eyes = 'center';
    await wait(1450, g);
    onFours(me);
    await animate(1200, g, t => sit(1 - easeInOut(t)));
  } finally {
    props.delete(cushion);
    me.rot = me.jump = 0;
    onFours(me);
    p.eyes = 'center';
  }
}

export default {
  label: 'Plays king',
  size: ['small', 'medium'],
  async idle(g) {
    if (!may(g, 'medium')) return quiet(g);
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    // Friends only now and then (less often, or never, as the screen's pace for getting together says);
    // asked to (a Show me), whenever there are any.
    const due = !me.idle || clockNow() - (me.reignAt ?? -Infinity) > AGAIN * gatherings().wait;
    const friends = due && chance(me.idle ? 0.6 : 1) ? cast.filter(o => free(me, o) && Math.hypot(o.x - me.x, o.y - me.y) < NEAR * me.s && (place(me, o, 1) || place(me, o, -1)))
      .sort((a, b) => Math.abs(a.x - me.x) - Math.abs(b.x - me.x)).slice(0, MOST) : [];
    if (friends.length && hooks.playWith?.(me, friends, court)) { me.reignAt = clockNow(); return; }     // together from here
    await court([g]);
  },
};
