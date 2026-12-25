// Trying on typefaces (Glyph): now and then it flips into another typeface of its own (serif,
// blackletter, handwriting, neon...), looks itself over, tries the next, and flips back into its
// own. With Cursor on screen and free, Cursor formats it instead: it comes over as the I-beam and
// drags across Glyph, selecting it (a blue highlight, Glyph gone pale like selected text), a little
// toolbar pops up over it, and with its pointing hand Cursor clicks B, I and U: Glyph goes bold
// (wider), italic (leaning) and underlined. A click aside and the selection's gone; Glyph admires
// itself a moment, then shakes it all off.
//
// Cursor needs the host's hooks.playWith (runtime/index.js); its pointer shapes are cursorshapes.js.
// formatted() is the meeting, with both run tokens (Glyph's first), for the gallery.

import { clockNow } from '../clock.js';
import { env, wait, animate, lerp, pick, rand } from '../core.js';
import { pulse } from '../companion.js';
import { travelTo, arrive, baseOf } from '../travel.js';
import { hooks, standHere, happyHop } from '../acts.js';
import { gatherings } from '../activity.js';
import { inSkin, layOver, liesOn, takeOff } from '../look-over.js';
import { blendHex } from '../color.js';
import { props } from '../stage.js';
import * as fx from '../particles.js';
import { turn } from './bounce.js';
import { beside, sameSurface } from './company.js';
import { friendNow } from './bitride.js';
import { drawPill, popIn, unitOf } from './badge.js';
import { become, asArrow, clickRing } from './cursorshapes.js';
import { flip, sizeTo, colorOf, overHead } from './glyphlooks.js';

const AGAIN = 2.5 * 60000;       // with Cursor at most once in this long (ms), at normal activity
const PICK = '#3D7FE0';          // selected text's blue
const BUTTONS = ['B', 'I', 'U'];
const SLANT = 0.16;              // its lean, italic (radians)

// Its own typefaces: its own skins with drawings of their own (none that somebody made for themselves).
const typefaces = me => Object.keys(me.design.skins || {}).filter(k => me.design.skins[k].body && !k.startsWith('my-'));

// Tries on its typefaces, a couple of them, and back into its own look.
async function tryOn(g) {
  const me = g.me, p = me.pose, keys = typefaces(me);
  if (!keys.length) return;
  const tries = [];
  while (tries.length < Math.min(3, keys.length)) { const k = pick(keys); if (!tries.includes(k)) tries.push(k); }
  let worn = null;                                          // the one it has on now
  try {
    for (const key of tries) {
      if (worn && !liesOn(me, worn)) return;                  // another skin was chosen meanwhile
      await flip(g, () => { if (worn) takeOff(me, worn); layOver(me, worn = inSkin(key)); });
      for (const e of ['down', 'left', 'right']) { p.eyes = e; await wait(rand(380, 520), g); }
      p.eyes = 'center';
      fx.star(me.x + 6 * me.s, me.y - 15 * me.s, 380);
      await wait(500, g);
    }
    await flip(g, () => takeOff(me, worn));
    await happyHop(g, 1);
  } finally {
    if (worn) takeOff(me, worn);
    p.eyes = 'center';
  }
}

// The selection behind it: the blue of selected text over `box()` (screen pixels), growing across
// it as `k` goes to 1, from its left edge (dir 1) or its right (-1).
function selectionProp(owner, box, dir) {
  const sel = { kind: 'selection', owner, k: 0, alpha: 0.85, draw() {
    const b = box();
    if (!b || sel.k <= 0) return;
    const w = (b.r - b.l) * sel.k;
    env.ctx.fillStyle = PICK;
    env.ctx.fillRect(Math.round(dir > 0 ? b.l : b.r - w), Math.round(b.t), Math.round(w), Math.round(b.b - b.t));
  } };
  props.add(sel);
  return sel;
}

// The little toolbar over it: B, I and U, each on a pill; a pressed one goes blue. `k` pops it in.
function toolbarProp(owner, G) {
  const bar = { kind: 'toolbar', owner, k: 0, pressed: new Set(), at: i => {
    const q = overHead(G, 6), u = unitOf(G.s);
    return { x: q.x + (i - 1) * 9 * u, y: q.y };
  }, drawFront() {
    if (bar.k <= 0) return;
    BUTTONS.forEach((ch, i) => {
      const q = bar.at(i), on = bar.pressed.has(ch);
      drawPill(env.ctx, { x: q.x, y: q.y, u: unitOf(G.s), color: on ? PICK : '#FFFFFF', edge: on ? null : '#9AA3B5', ink: on ? '#FFFFFF' : '#26324A', text: ch, k: popIn(Math.min(1, bar.k)) });
    });
  } };
  props.add(bar);
  return bar;
}

// The underline under it, drawn left to right as `k` goes to 1.
function underlineProp(owner, G) {
  const line = { kind: 'underline', owner, k: 0, drawFront(now) {
    const b = G.bbox;
    if (!b || line.k <= 0) return;
    const t = Math.max(1, Math.round(G.s * 0.8));
    env.ctx.fillStyle = colorOf(G, 'D', now);
    env.ctx.fillRect(Math.round(b.l - G.s), Math.round(G.y + G.s), Math.round((b.r - b.l + 2 * G.s) * line.k), t);
  } };
  props.add(line);
  return line;
}

// Cursor's tip turned toward dir (-1, 1): a smooth turn of its whole drawing (0: upright again).
const pointAt = (gC, dir) => { const C = gC.me, r0 = C.rot; C.rotAround = 'center'; return animate(180, gC, t => { C.rot = lerp(r0, dir * 0.3, t); }); };

// The meeting, with Glyph's token first.
export async function formatted(gG, gC) {
  const G = gG.me, C = gC.me;
  standHere(G); standHere(C);
  if (!G.anchor) return;
  const side = -1;                                          // it selects from the left
  await travelTo(beside(G, Math.sign(C.x - G.x) || side), gC);
  if (!sameSurface(C, G)) return;
  turn(G, 0);
  const s = G.s, W = G.shapes.normal.bw, H = G.shapes.normal.bh, base = baseOf(G.anchor);
  const box = () => G.bbox && { l: G.bbox.l - s, r: G.bbox.r + s, t: G.bbox.t - s, b: G.y };
  let sel = null, bar = null, line = null;
  try {
    // The I-beam drags across it from one side to the other: selected.
    become(C, 'ibeam');
    const from = C.x < G.x ? -1 : 1, x0 = C.x, x1 = G.x - from * (W / 2 + 4) * s;
    C.pose.eyes = from < 0 ? 'right' : 'left';
    G.pose.eyes = from < 0 ? 'left' : 'right';
    await wait(400, gC);
    sel = selectionProp(C, box, -from);
    C.moving = true;                                        // (moved by hand: not held to its spot)
    await animate(700, gC, t => {
      C.x = lerp(x0, x1, t);
      sel.k = t;
      if (t > 0.3) G.tint = c => blendHex(c, '#FFFFFF', 0.45);
    });
    // The toolbar, and B, I, U with the pointing hand.
    bar = toolbarProp(C, G);
    await animate(200, gC, t => { bar.k = t; });
    become(C, 'point');
    G.pose.eyes = 'up';
    for (let i = 0; i < BUTTONS.length; i++) {
      const q = bar.at(i), dir = Math.sign(q.x - C.x) || 1;
      await pointAt(gC, dir);
      await wait(160, gC);
      clickRing(q.x, q.y - 4 * unitOf(s), s);
      pulse(C, 'squash');
      bar.pressed.add(BUTTONS[i]);
      if (BUTTONS[i] === 'B') {                             // bold: it fills out, a column wider each side
        for (let k = 1; k <= 2; k++) { sizeTo(G, W + k, H); await wait(70, gG); }
        pulse(G, 'squash');
      } else if (BUTTONS[i] === 'I') {                      // italic: it leans
        G.rotAround = 'feet';
        await animate(220, gG, t => { G.rot = SLANT * t; });
      } else {                                              // underlined
        line = underlineProp(C, G);
        await animate(260, gG, t => { line.k = t; });
      }
      await wait(380, gC);
    }
    // A click aside: the selection and the toolbar go.
    await pointAt(gC, 0);
    C.rot = 0; C.rotAround = 'feet';
    clickRing(C.x + from * -10 * s, C.y - 6 * s, s);
    props.delete(sel); sel = null;
    await animate(160, gC, t => { bar.k = 1 - t; });
    props.delete(bar); bar = null;
    G.tint = null;
    asArrow(C);
    C.pose.eyes = G.x < C.x ? 'left' : 'right';
    // It admires itself...
    for (const e of ['down', 'left', 'right', 'center']) { G.pose.eyes = e; await wait(380, gG); }
    fx.star(G.x + 8 * s, G.y - 16 * s, 420);
    await wait(500, gG);
    // ...and shakes it all off.
    for (let k = 0; k < 4; k++) await animate(70, gG, t => { G.rot = SLANT * (1 - (k + t) / 4) + (k % 2 ? 1 : -1) * 0.05 * Math.sin(t * Math.PI); });
    G.rot = 0; G.rotAround = 'feet';
    sizeTo(G, W, H);
    await animate(180, gG, t => { line.k = 1 - t; });
    props.delete(line); line = null;
    C.pose.eyes = 'center';
    const q = base.geom();
    if (q) arrive(C, { ledge: base, dx: C.x - q.x1, rest: 'stand' });
    await Promise.allSettled([happyHop(gG, 1), happyHop(gC, 1)]);
  } finally {
    for (const prop of [sel, bar, line]) if (prop) props.delete(prop);
    G.tint = null; G.rot = 0; G.rotAround = 'feet';
    sizeTo(G, W, H);
    G.pose.eyes = 'center';
    C.rot = 0; C.rotAround = 'feet';
    if (C.pose.variant) asArrow(C);
    if (C.moving && C.anchor) C.moving = false;             // cut short: back to its spot
  }
}

export default {
  label: 'Tries on typefaces, and Cursor formats it',
  // Who it does this with (Show me brings Cursor on screen when it isn't: runtime/showme.js).
  partners: ['cursor'],
  async idle(g) {
    const me = g.me;
    standHere(me);
    if (!me.anchor) return;
    turn(me, 0);
    const due = !me.idle || clockNow() - (me.formattedAt ?? -Infinity) > AGAIN * gatherings().wait;
    const cursor = due ? await friendNow(g, 'cursor') : null;
    if (cursor && hooks.playWith?.(me, [cursor], ([gG, gC]) => formatted(gG, gC))) { me.formattedAt = clockNow(); return; }   // together from here
    await tryOn(g);
  },
};
