// Snow that comes down on somebody: what falls off a window (clumps.js) and meets a companion on its way bursts on it, and enough of it at once
// buries it, up to its eyes. It waits in there for a moment, digs itself out and shakes. Whom it meets goes by the rules for a ball (hits.js).
import { env, wait, tick, animate, clamp, hash, rand, easeOut } from '../core.js';
import { clockNow } from '../clock.js';
import { baseOf, setShape, snapShape, spanOf, standHere } from '../companion.js';
import { takesClick } from '../clickable.js';
import { fallDown } from '../travel.js';
import { props } from '../stage.js';
import { shake, snowBurst, wriggleOut } from '../abilities/snowdive.js';
import { stands } from './hits.js';
import { eyeLine, eyesTall, settles } from './reactions.js';

export function createBury({ kind, cast, hits }) {
  const { buried: { units: enough, within, bursts } } = kind;
  const falls = new WeakMap();       // a lump -> { y: how far down it was when it was looked at last, amid: who stood in the snow that came off there }
  const lately = new WeakMap();      // a companion -> what came down on it, [{ at, units }]
  const touches = (me, x, y) => me.bbox && me.hit && [x, x - env.S, x + env.S].some(at => takesClick(me.hit, at, y));

  // Whom a lump met first on its way from `from` to `to`, and how high up: { me, y }, or null.
  function meets(x, from, to, amid) {
    const { S } = env;
    let first = null;
    for (const me of cast()) {
      const { bbox: b } = me;
      if (!b || x < b.l - S || x > b.r + S || to < b.t || from > b.b || amid.includes(me)) continue;
      const end = Math.min(to, b.b, first?.y ?? Infinity);
      let y = Math.min(end, Math.max(from, b.t));
      while (y < end && !touches(me, x, y)) y = Math.min(end, y + S / 2);
      if (touches(me, x, y) && hits.open(me) !== 'no') first = { me, y };
    }
    return first;
  }

  // Once a frame, after the lumps have fallen on (`landed`: those that came down in it). Gives all that are down now, on the ground or on somebody:
  // that is where their snow lies then.
  function step({ chunks }, landed) {
    const met = (lump, y) => {
      if (!falls.has(lump)) falls.set(lump, { y: lump.y, amid: cast().filter(me => touches(me, lump.x, lump.y)) });
      const fall = falls.get(lump), it = y > fall.y ? meets(lump.x, fall.y, y, fall.amid) : null;
      fall.y = y;
      if (it) comesDown(it, lump);
      return it !== null;
    };
    for (const lump of landed) met(lump, lump.toY);
    const caught = chunks.filter(({ lump, y }) => met(lump, y));
    if (!caught.length) return landed;
    for (const one of caught) chunks.splice(chunks.indexOf(one), 1);
    return [...landed, ...caught.map(({ lump }) => lump)];
  }
  function comesDown({ me, y }, { x, units }) {
    snowBurst(x, y, env.S, bursts, 0.6);
    hits.stick(me, x, y, units);
    if (!stands(me)) return;
    const now = clockNow(), all = [...(lately.get(me) ?? []).filter(({ at }) => now - at < within), { at: now, units }];
    lately.set(me, all);
    if (all.reduce((sum, one) => sum + one.units, 0) >= enough && hits.react(me, underSnow)) { lately.delete(me); hits.touched(me); hits.clean(me); }
  }
  return { step };
}

// ---------- in the heap ----------
const PEERS = [['closed', 0.1], ['wide', 0.16], ['left', 0.2], ['right', 0.22], ['up', 0.18], ['closed', 0.05], ['center', 0.09]];   // [its eyes, for what share of the time]

// `lid`: so high at most (units) is the snow that lies on its head, too, down to its eyes. (None on eyes that are all there is up there, a snail's.)
export async function underSnow(g, { kind, contact, lid = 0 }) {
  const { me } = g, { heaps, waits, digs, hop, falls } = kind.buried, p = me.pose;
  if (!me.anchor) await fallDown(g);                       // (its bed is gone)
  const place = contact.anchor && me.anchor;
  standHere(me); setShape(me, 'normal', 'front'); snapShape(me);
  Object.assign(p, { eyes: 'closed', pace: 0 });
  me.steady = true;
  await tick(g);                                           // (drawn like that once, it's known where its eyes are)
  const own = me.s / env.S, eyes = eyeLine(me), top = -me.rig.top, heap = heapOver(me, Math.floor(eyes * own), kind);
  // (Above its eyes, a pixel of it shows if there is that much.)
  const over = top - eyes - eyesTall(me), brow = Math.ceil((top - over + (over > 1 ? 1 : 0)) * own);
  const lies = lid && over > 0 && heapOver(me, Math.min(lid, Math.round(top * own) + 3 - brow), kind, { from: brow, wider: 1 });
  await animate(heaps, g, t => { heap.up = easeOut(t); if (lies) lies.up = Math.min(1, 2 * t); });
  for (const [eyes, share] of PEERS) { p.eyes = eyes; await wait(waits * share, g); }
  // It digs: the heap heaves, and snow flies off its top.
  p.eyes = 'closed';
  let next = 0;
  await animate(digs, g, t => {
    heap.aside = Math.sin(t * Math.PI * 8) * 0.8;
    if (lies) lies.aside = 1.5 * heap.aside;
    if (t >= next) { next += 0.2; snowBurst(me.x + rand(-4, 4) * me.s, me.y - heap.high * env.S, env.S, 3, 0.7); }
  });
  if (props.delete(lies)) snowBurst(me.x, me.y - (brow + lies.high / 2) * env.S, env.S, 14, 1);
  heap.aside = 0; p.pace = 1; me.steady = false;
  animate(falls, g, t => { heap.up = 1 - t; }).catch(() => {});
  p.armL = p.armR = 'up';
  await wriggleOut(g, { hop });
  p.eyes = 'wide'; p.armL = p.armR = 'side';
  await shake(g);
  props.delete(heap);
  p.eyes = 'center';
  settles(me, place);
}

// The heap in front of it, `high` units up at its middle, `wider` than it at either end. up: how much of it there is, aside: how far its top is to one side (units).
// `from`: how far up from its feet it begins.
function heapOver(me, high, { buried, colors }, { from: base = 0, wider = buried.wider } = {}) {
  const own = me.s / env.S, [left, right] = spanOf(me);
  const heap = { kind: 'snowHeap', owner: me, high, up: 0, aside: 0, drawFront() {
    const { ctx, S } = env, q = me.anchor && baseOf(me.anchor).geom(), flat = 1 + 0.4 * (1 - heap.up);
    // It ends where the window does.
    const l = Math.max(Math.round((left * own - wider) * flat), q ? Math.ceil((q.x1 - me.x) / S) : -Infinity), r = Math.min(Math.round((right * own + wider) * flat), q ? Math.floor((q.x2 - me.x) / S) : Infinity);
    const tall = c => {
      const u = (c + 0.5 - (l + r) / 2 - heap.aside) / ((r - l) / 2), round = Math.max(0, 1 - Math.abs(u) ** 3.5) ** 0.8;
      return c < l || c >= r ? 0 : Math.round(high * heap.up * round - hash(c >> 1, high, 3) * Math.min(1, 3 * (1 - Math.abs(u))));
    };
    const X = Math.round(me.x), Y = Math.round(me.y);
    for (let c = l; c < r; c++) {
      const h = tall(c), step = h - tall(c + 1);
      if (h <= 0) continue;
      const paint = (color, from, n) => { ctx.fillStyle = color; ctx.fillRect(X + c * S, Y - (base + from + n) * S, S, n * S); };
      paint(colors.body, 0, h);
      if (step > 0) paint(colors.shade, Math.max(0, h - 1 - step), Math.min(h, step + 1));
      paint(colors.top, h - 1, 1);
      if (h > 4) for (let k = 1; k < h - 2; k++) if (hash(c, k, 9) < 0.07) paint(colors.shade, k, 1);
      if (h > 1) paint(colors.shade, 0, 1);
    }
  } };
  props.add(heap);
  return heap;
}
