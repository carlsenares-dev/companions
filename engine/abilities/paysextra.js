// "When I use a word, it means just what I choose it to mean": a word comes along on its own two legs, Humpty Dumpty says what it means, and it
// had no idea. He makes it work hard, so he pays it extra. A friend who watches would like something, too, and isn't a word.
//
// The friend needs the host's hooks.playWith (runtime/index.js), and only what every companion has. lesson() is the scene with both run tokens,
// his own first.

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, chance, pick, easeInOut, isCurrent, still } from '../core.js';
import { cast, setShape, handPoint, pulse } from '../companion.js';
import { baseOf, travelTo } from '../travel.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import { say, saying, spoken } from '../speech.js';
import { drawText, textWidth, reach } from '../pixelfont.js';
import { props } from '../stage.js';
import { blit, sprite } from '../pixels.js';
import * as fx from '../particles.js';
import { free, sameSurface } from './company.js';
import { placeOn } from './footing.js';
import { seatFor, halfOf } from './audience.js';
import { roomFor } from './notaparts.js';
import { composed } from './humptyparts.js';
import { turnedAbout } from './whaleparts.js';

const AGAIN = 7 * 60000;         // with a friend at most once in this long (ms), at normal activity
const NEAR = 120;                // how far away it may be (his pixels)
const HIGH = 9, LEGS = 2;        // of a word: its card and its legs (his pixels)
// Words, and what they mean.
const MEANINGS = [
  [saying('Soon'), saying('It means: not today.')],
  [saying('Cloud'), saying('It means: a wall with no bricks.')],
  [saying('Update'), saying('It means: a nap with a bar.')],
  [saying('Monday'), saying('It means: a kind of weather.')],
  [saying('Cookie'), saying('It means: a very small wheel.')],
];
const COIN = sprite(`
.GG.
GLGg
GGGg
.gg.`, { G: '#FFD24A', L: '#FFF2B0', g: '#D9992A' }, -2, -2);

const unit = me => Math.max(1, Math.round(me.s * 0.6));
// How wide a word is, legs and all (his pixels).
const widthOf = (me, word) => Math.ceil((textWidth(spoken(word)) * unit(me)) / me.s) + 4;
// A word at at() ({ x, y }: under its middle) + x: `hop` how high it is off the ground, `step` how far it has walked (his pixels), `lean`, `k` how much
// of it is there (0 to 1), `coin`: it has one on its head.
function wordProp(me, at, word) {
  const text = spoken(word).toUpperCase(), wide = widthOf(me, word), o = { kind: 'legword', owner: me, x: 0, hop: 0, step: 0, lean: 0, droop: 0, k: 1, coin: false, alpha: 1 };
  const card = (x, y, now) => {
    const { ctx } = env, { s } = me, u = unit(me), w = wide * s, h = HIGH * s, walks = o.step ? Math.sin(o.step) : 0, top = -(HIGH + LEGS) * s + Math.round(o.droop * s);
    ctx.save();
    ctx.translate(x, y); ctx.scale(o.k, o.k);
    ctx.fillStyle = '#3A3A44';
    for (const side of [-1, 1]) ctx.fillRect(Math.round(side * w * 0.22 - s / 2 + side * walks * s), -LEGS * s, s, LEGS * s - Math.max(0, side * walks) * s * 0.7);
    ctx.fillStyle = '#C9A96A'; ctx.fillRect(-Math.floor(w / 2), top, w, h);
    ctx.fillStyle = '#F6E3B4'; ctx.fillRect(-Math.floor(w / 2), top, w, h - s);
    drawText(ctx, text, -Math.round((textWidth(text) * u) / 2), top + Math.round((h - s - 5 * u + reach(text).up * u / 2) / 2), u, '#35528C');
    if (o.coin) blit(COIN, 0, top - 2 * s, s, now, null);
    ctx.restore();
  };
  const paint = now => { const q = at(), { s } = me; if (o.k > 0) turnedAbout(q.x + o.x * s, q.y - o.hop * s, (wide / 2 + 16) * s, o.lean, (x, y) => card(x, y, now)); };
  // (It comes out from behind him.)
  o.front = false; o.draw = now => { if (!o.front) paint(now); }; o.drawFront = now => { if (o.front) paint(now); };
  props.add(o);
  return o;
}
const walks = (g, o, to, ms) => { const a = o.x; return animate(ms, g, t => { o.x = lerp(a, to, t); o.step = 1 + t * ms / 70; o.hop = 0.7 * Math.abs(Math.sin(o.step)); o.lean = 0.05 * Math.sin(o.step); if (t >= 1) Object.assign(o, { step: 0, hop: 0, lean: 0 }); }); };
const jumps = (g, o, high, ms, n = 1) => animate(ms, g, t => { o.hop = high * Math.abs(Math.sin(Math.PI * n * t)); });
// A coin flies from his hand to to() and rings.
async function pays(g, out, side, to) {
  const me = g.me, p = me.pose, { s } = me, arm = side > 0 ? 'armR' : 'armL', a = handPoint(me, side > 0 ? 'R' : 'L');
  let q = { x: a.x, y: a.y };
  const coin = { kind: 'wordcoin', owner: me, alpha: 1, drawFront: now => blit(COIN, q.x, q.y, s, now, null) };
  p[arm] = 1.6; props.add(coin); out.push(coin);
  fx.star(q.x, q.y - 3 * s, 300);
  await wait(260, g);
  p[arm] = 2.4;
  await animate(420, g, t => { const b = to(); q = { x: lerp(a.x, b.x, t), y: lerp(a.y - 2 * s, b.y, t) - 52 * s * t * (1 - t) }; });
  props.delete(coin); p[arm] = 'side';
  fx.burst(q.x, q.y, s, ['#FFF2B0', '#FFD24A'], 7, 11, 20, 380);
}

export async function lesson([g, gF], [word, meaning] = pick(MEANINGS)) {
  const me = g.me, F = gF?.me, p = me.pose, { s } = me, out = [], put = o => { out.push(o); return o; };
  standHere(me); if (F) standHere(F);
  if (!me.anchor || (F && !F.anchor)) return;
  const base = baseOf(me.anchor), wide = widthOf(me, word), away = 8 + wide / 2, need = away + wide / 2 + 1;
  try {
    setShape(me, 'normal', 'front');
    let side = F ? Math.sign(F.x - me.x) || 1 : me.x < env.W / 2 ? 1 : -1, room = true;
    if (!F) room = await roomFor(g, side < 0 ? need : 6, side > 0 ? need : 6, true);
    else {
      const seat = seatFor(me, side, F, away + wide / 2 + 4);
      if (seat) await travelTo(seat, gF, 'walk');
      if (!sameSurface(me, F)) return;
      still(g);
      side = Math.sign(F.x - me.x) || side;
      setShape(F, 'normal', 'front'); F.pose.eyes = side > 0 ? 'left' : 'right';
      room = Math.abs(F.x - me.x) - halfOf(F) >= (need - 1) * s;
    }
    if (!room) { p.variant = 'proud'; await say(g, 'No room for a word.', 1300); return; }
    const home = placeOn(base, me.x, me.y);
    const there = side > 0 ? 'right' : 'left', back = side > 0 ? 'left' : 'right', card = put(wordProp(me, home, word)), eyes = e => { if (F && isCurrent(gF)) F.pose.eyes = e; };
    p.eyes = there;
    // Out it comes.
    await animate(260, g, t => { card.k = t; }); card.k = 1;
    await walks(g, card, side * (away + 3), 760);
    card.front = true;
    await walks(g, card, side * away, 160);
    Object.assign(p, { variant: 'proud', eyes: 'center', [side > 0 ? 'armR' : 'armL']: 1.5 });
    await wait(240, g);
    await say(g, meaning, 1700);
    p[side > 0 ? 'armR' : 'armL'] = 'side';
    // It does?
    await jumps(g, card, 5, 260);
    await animate(720, g, t => { card.lean = 0.16 * Math.sin(t * Math.PI * 4) * (1 - 0.4 * t); });
    card.lean = 0;
    if (F) { eyes('wide'); await say(gF, '?', 620); } else await wait(260, g);
    await say(g, 'It means what I say.', 1300);
    await animate(420, g, t => { card.droop = 1.6 * easeInOut(t); card.lean = side * 0.07 * easeInOut(t); });
    await wait(420, g);
    // That is hard work for a word.
    Object.assign(p, { variant: null, eyes: there });
    await say(g, 'I pay extra.', 850);
    await pays(g, out, side, () => { const q = home(); return { x: q.x + card.x * s, y: q.y - (HIGH + LEGS + 1) * s }; });
    Object.assign(card, { coin: true, droop: 0, lean: 0 });
    await jumps(g, card, 5, 620, 3);
    card.hop = 0;
    if (F) eyes('down');
    // Off it goes, before he thinks of something else.
    card.front = false;
    await walks(g, card, side * 2, 520);
    await animate(200, g, t => { card.k = 1 - t; });
    props.delete(card);
    fx.puff(me.x + side * 4 * s, me.y, s);
    if (!F) { Object.assign(p, { variant: 'proud', eyes: 'center' }); await wait(520, g); return; }
    // And what about somebody who has listened all the time?
    eyes(back);
    Object.assign(F.pose, { [side > 0 ? 'armL' : 'armR']: 1.4 });
    await animate(300, gF, t => { F.jump = 4 * F.s * 4 * t * (1 - t); });
    await wait(420, g);
    p.eyes = there; await wait(360, g);
    p.variant = 'proud';
    await say(g, 'You are not a word.', 1300);
    Object.assign(F.pose, { armL: 'side', armR: 'side' }); eyes('down'); pulse(F, 'squash');
    await wait(900, g);
    // (Well.)
    p.variant = null; p.eyes = 'up'; await wait(420, g); p.eyes = there;
    await pays(g, out, side, () => ({ x: F.x, y: F.bbox ? F.bbox.t : F.y - F.shape.bh * F.s }));
    eyes('wide'); fx.star(F.x, F.bbox ? F.bbox.t - 2 * s : F.y - 14 * s, 420);
    await wait(200, gF);
    F.pose.eyes = 'closed';
    await happyHop(gF, 2);
    await wait(200, g);
  } finally {
    for (const o of out) props.delete(o);
    if (isCurrent(g)) composed(me);
    if (gF && isCurrent(gF)) { F.jump = 0; Object.assign(F.pose, { eyes: 'center', armL: 'side', armR: 'side' }); setShape(F, 'normal', 'front'); }
  }
}

export default {
  label: 'Pays words extra',
  size: 'medium',
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    const due = !me.idle || clockNow() - (me.metAt ?? -Infinity) > AGAIN * gatherings().wait, off = o => Math.abs(o.x - me.x);
    if (due && chance(me.idle ? 0.6 : 1)) {
      const friend = cast.filter(o => free(me, o) && sameSurface(me, o) && off(o) < NEAR * me.s).sort((a, b) => off(a) - off(b))[0];
      if (friend && hooks.playWith?.(me, [friend], gs => lesson(gs))) { me.metAt = clockNow(); return; }      // together from here
    }
    await lesson([g]);
  },
};
